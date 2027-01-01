// tinyasr-httpd: a minimal local HTTP adapter around Telegram's TinyASR (dkaraush/tinyasr).
//
// Why this exists: the upstream library is a Rust static lib with a C API — there is no
// transcription server. This adapter turns it into one, so the Next.js backend (and only
// the backend) can POST raw mono 16 kHz float32 PCM and get Persian text back.
//
//   GET  /health                  → engine/model status (no secrets)
//   POST /transcribe?lang=fa      → raw f32le PCM in, {"text": "..."} out
//
// The model is loaded once, at startup, and reused. Inference is CPU-bound, so calls are
// serialized behind one mutex (the model may technically serve several files, but one
// recognition at a time keeps latency predictable and RAM flat). Bind to 127.0.0.1.
//
// Build: g++ -O2 -std=c++17 -I<tinyasr>/include main.cpp <tinyasr>/target/release/libtinyasr.a -lpthread -ldl -lm -o tinyasr-httpd
// (scripts/tinyasr-install.sh does all of this, including the model download and self-test.)

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>

#include <cerrno>
#include <chrono>
#include <csignal>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <iterator>
#include <mutex>
#include <string>
#include <sys/select.h>
#include <thread>
#include <vector>

extern "C" {
#include "tinyasr.h"
}

namespace {

constexpr const char* kVersion = "0.1.0";
constexpr size_t kMaxBody = 8 * 1024 * 1024;      // 60 s * 64 KB/s ≈ 3.84 MB; headroom above
constexpr size_t kReadChunk = 64 * 1024;

struct Engine {
  tinyasr_models* models = nullptr;
  std::mutex infer;
  std::chrono::steady_clock::time_point started = std::chrono::steady_clock::now();
  std::string modelPath;
  std::string vadPath;
  uint32_t threads = 4;
};

Engine g_engine;

// ---------- tiny JSON emission (string escaping only; no dependencies) ----------

std::string json_escape(const std::string& in) {
  std::string out;
  out.reserve(in.size() + 16);
  for (unsigned char ch : in) {
    switch (ch) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (ch < 0x20) {
          char buf[8];
          std::snprintf(buf, sizeof buf, "\\u%04x", ch);
          out += buf;
        } else {
          out += static_cast<char>(ch);
        }
    }
  }
  return out;
}

// ---------- tiny JSON parsing for the engine's words arrays ----------
// The engine emits well-formed machine JSON: [{"text":"سلام","start":0.5,"end":0.9}, {"text":"،","join":true,...}].
// We extract only what we need: each word's text and whether it must not be spaced.

struct Word {
  std::string text;
  bool join = false;
};

std::vector<Word> parse_words(const std::string& json) {
  std::vector<Word> words;
  size_t i = 0;
  const size_t n = json.size();
  while (i < n) {
    // find the next object start
    size_t obj = json.find('{', i);
    if (obj == std::string::npos) break;
    size_t depth = 1, j = obj + 1;
    for (; j < n && depth; j++) {
      if (json[j] == '{') depth++;
      else if (json[j] == '}') depth--;
      else if (json[j] == '"') { // skip strings wholesale so braces inside them don't confuse depth
        j++;
        while (j < n && json[j] != '"') { if (json[j] == '\\') j++; j++; }
      }
    }
    std::string body = json.substr(obj + 1, j - obj - 2);
    Word word;
    // "text" : "..."
    size_t t = body.find("\"text\"");
    if (t != std::string::npos) {
      size_t colon = body.find(':', t);
      size_t q1 = body.find('"', colon);
      if (q1 != std::string::npos) {
        std::string raw;
        for (size_t k = q1 + 1; k < body.size();) {
          char ch = body[k++];
          if (ch == '"') break;
          if (ch == '\\' && k < body.size()) {
            char esc = body[k++];
            switch (esc) {
              case 'n': raw += '\n'; break;
              case 't': raw += '\t'; break;
              case 'r': raw += '\r'; break;
              case 'u': {
                unsigned code = 0;
                for (int d = 0; d < 4 && k < body.size(); d++, k++) code = code * 16 + (body[k] >= 'a' ? body[k] - 'a' + 10 : body[k] >= 'A' ? body[k] - 'A' + 10 : body[k] - '0');
                if (code < 0x80) raw += static_cast<char>(code);
                else if (code < 0x800) { raw += static_cast<char>(0xC0 | (code >> 6)); raw += static_cast<char>(0x80 | (code & 0x3F)); }
                else { raw += static_cast<char>(0xE0 | (code >> 12)); raw += static_cast<char>(0x80 | ((code >> 6) & 0x3F)); raw += static_cast<char>(0x80 | (code & 0x3F)); }
                continue;
              }
              default: raw += esc;
            }
          } else {
            raw += ch;
          }
        }
        word.text = std::move(raw);
      }
    }
    size_t jj = body.find("\"join\"");
    if (jj != std::string::npos) {
      size_t colon = body.find(':', jj);
      size_t k = colon + 1;
      while (k < body.size() && (body[k] == ' ' || body[k] == '\t')) k++;
      word.join = body.compare(k, 4, "true") == 0;
    }
    if (!word.text.empty()) words.push_back(std::move(word));
    i = j;
  }
  return words;
}

std::string join_words(const std::vector<Word>& words) {
  std::string out;
  bool first = true;
  for (const auto& word : words) {
    if (!first && !word.join) out += ' ';
    out += word.text;
    first = false;
  }
  return out;
}

// ---------- HTTP plumbing (single process, thread per connection) ----------

struct Request {
  std::string method;
  std::string path;
  std::string query;
  std::string contentType;
  std::string body;
};

bool read_request(int fd, Request& out) {
  std::string head;
  char buf[4096];
  size_t headerEnd = std::string::npos;
  while ((headerEnd = head.find("\r\n\r\n")) == std::string::npos) {
    ssize_t n = recv(fd, buf, sizeof buf, 0);
    if (n <= 0) return false;
    head.append(buf, static_cast<size_t>(n));
    if (head.size() > 64 * 1024) return false;
  }
  std::string headerBlock = head.substr(0, headerEnd);
  std::string rest = head.substr(headerEnd + 4);

  // request line
  size_t lineEnd = headerBlock.find("\r\n");
  std::string line = headerBlock.substr(0, lineEnd);
  size_t sp1 = line.find(' ');
  size_t sp2 = line.find(' ', sp1 + 1);
  if (sp1 == std::string::npos || sp2 == std::string::npos) return false;
  out.method = line.substr(0, sp1);
  std::string target = line.substr(sp1 + 1, sp2 - sp1 - 1);
  size_t q = target.find('?');
  out.path = q == std::string::npos ? target : target.substr(0, q);
  out.query = q == std::string::npos ? "" : target.substr(q + 1);

  // headers we care about
  size_t contentLength = 0;
  size_t pos = lineEnd + 2;
  while (pos < headerBlock.size()) {
    size_t eol = headerBlock.find("\r\n", pos);
    std::string hline = headerBlock.substr(pos, eol - pos);
    size_t colon = hline.find(':');
    if (colon != std::string::npos) {
      std::string name = hline.substr(0, colon), value = hline.substr(colon + 1);
      while (!value.empty() && value.front() == ' ') value.erase(0, 1);
      while (!value.empty() && value.back() == ' ') value.pop_back();
      for (auto& c : name) c = static_cast<char>(tolower(static_cast<unsigned char>(c)));
      if (name == "content-length") contentLength = static_cast<size_t>(std::atoll(value.c_str()));
      else if (name == "content-type") {
        // strip parameters
        size_t semi = value.find(';');
        out.contentType = value.substr(0, semi);
        while (!out.contentType.empty() && out.contentType.back() == ' ') out.contentType.pop_back();
      }
    }
    pos = eol + 2;
  }
  if (contentLength > kMaxBody) return false;
  std::string body = std::move(rest);
  while (body.size() < contentLength) {
    ssize_t n = recv(fd, buf, sizeof buf, 0);
    if (n <= 0) return false;
    body.append(buf, static_cast<size_t>(n));
  }
  out.body = body.substr(0, contentLength);
  return true;
}

void send_response(int fd, int status, const char* statusText, const std::string& body, const char* contentType = "application/json") {
  char head[512];
  int headLen = std::snprintf(head, sizeof head,
    "HTTP/1.1 %d %s\r\nContent-Type: %s\r\nContent-Length: %zu\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n",
    status, statusText, contentType, body.size());
  std::string out(head, static_cast<size_t>(headLen));
  out += body;
  ssize_t sent = 0;
  while (sent < static_cast<ssize_t>(out.size())) {
    ssize_t n = send(fd, out.data() + sent, out.size() - static_cast<size_t>(sent), 0);
    if (n <= 0) break;
    sent += n;
  }
}

std::string query_value(const std::string& query, const std::string& key) {
  size_t pos = 0;
  while (pos <= query.size()) {
    size_t amp = query.find('&', pos);
    std::string pair = query.substr(pos, amp == std::string::npos ? std::string::npos : amp - pos);
    size_t eq = pair.find('=');
    if (eq != std::string::npos && pair.substr(0, eq) == key) return pair.substr(eq + 1);
    if (amp == std::string::npos) break;
    pos = amp + 1;
  }
  return "";
}

std::string languages_json() {
  uint32_t count = tinyasr_lang_count(g_engine.models);
  std::string out = "[";
  for (uint32_t i = 0; i < count; i++) {
    const char* lang = tinyasr_lang(g_engine.models, i);
    if (i) out += ',';
    out += '"';
    out += json_escape(lang ? lang : "");
    out += '"';
  }
  out += ']';
  return out;
}

std::string query_lang(const std::string& query) {
  std::string lang = query_value(query, "lang");
  return lang.empty() ? "fa" : lang;
}

void handle(int fd) {
  Request req;
  if (!read_request(fd, req)) {
    send_response(fd, 400, "Bad Request", "{\"error\":\"bad request\"}");
    return;
  }

  if (req.method == "GET" && req.path == "/health") {
    auto uptime = std::chrono::duration_cast<std::chrono::seconds>(std::chrono::steady_clock::now() - g_engine.started).count();
    std::string body = std::string("{\"ok\":true,\"engine\":\"tinyasr\",\"version\":") + std::to_string(tinyasr_version()) +
      ",\"httpd\":\"" + kVersion + "\",\"vad\":true,\"threads\":" + std::to_string(g_engine.threads) +
      ",\"languages\":" + languages_json() + ",\"uptimeSec\":" + std::to_string(uptime) + "}";
    send_response(fd, 200, "OK", body);
    return;
  }

  if (req.method == "POST" && req.path == "/transcribe") {
    std::string lang = query_lang(req.query);
    // the model must actually contain this language
    bool known = false;
    for (uint32_t i = 0, n = tinyasr_lang_count(g_engine.models); i < n; i++) {
      const char* candidate = tinyasr_lang(g_engine.models, i);
      if (candidate && lang == candidate) { known = true; break; }
    }
    if (!known) {
      send_response(fd, 400, "Bad Request", std::string("{\"error\":\"language not in model\",\"available\":") + languages_json() + "}");
      return;
    }
    if (req.contentType != "application/x-pcm+f32le") {
      send_response(fd, 415, "Unsupported Media Type", "{\"error\":\"expected application/x-pcm+f32le\"}");
      return;
    }
    if (req.body.size() < sizeof(float) * 1600 || req.body.size() % sizeof(float) != 0) {
      send_response(fd, 400, "Bad Request", "{\"error\":\"invalid audio\"}");
      return;
    }

    std::lock_guard<std::mutex> lock(g_engine.infer);
    const auto started = std::chrono::steady_clock::now();
    char err[512] = {0};
    tinyasr_file* file = tinyasr_file_new(g_engine.models, lang.c_str(), 0, err, sizeof err);
    if (!file) {
      std::string body = std::string("{\"error\":\"engine start failed\",\"detail\":\"") + json_escape(err) + "\"}";
      send_response(fd, 502, "Bad Gateway", body);
      return;
    }
    // copy out of the network buffer: req.body is not guaranteed to be float-aligned
    std::vector<float> samples(req.body.size() / sizeof(float));
    std::memcpy(samples.data(), req.body.data(), samples.size() * sizeof(float));
    size_t count = samples.size();
    // feed in ~1 s windows; the engine keeps a bounded streaming window internally
    size_t done = 0;
    while (done < count) {
      size_t n = count - done > 16000 ? 16000 : count - done;
      tinyasr_file_push(file, samples.data() + done, n);
      done += n;
    }
    tinyasr_file_finish(file);
    std::string json;
    std::vector<Word> words;
    while (const char* chunk = tinyasr_file_next(file)) {
      auto parsed = parse_words(chunk);
      words.insert(words.end(), std::make_move_iterator(parsed.begin()), std::make_move_iterator(parsed.end()));
      (void)json;
    }
    tinyasr_file_free(file);

    std::string text = join_words(words);
    const auto elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - started).count();
    const double seconds = static_cast<double>(count) / 16000.0;
    std::fprintf(stderr, "[tinyasr-httpd] lang=%s bytes=%zu seconds=%.2f latencyMs=%lld rtf=%.2f words=%zu\n",
                 lang.c_str(), req.body.size(), seconds, static_cast<long long>(elapsed),
                 seconds > 0 ? static_cast<double>(elapsed) / 1000.0 / seconds : 0.0, words.size());
    std::string body = std::string("{\"text\":\"") + json_escape(text) + "\",\"words\":" + std::to_string(words.size()) +
      ",\"latencyMs\":" + std::to_string(elapsed) + "}";
    send_response(fd, 200, "OK", body);
    return;
  }

  send_response(fd, 404, "Not Found", "{\"error\":\"not found\"}");
}

void* connection_thread(void* arg) {
  int fd = static_cast<int>(reinterpret_cast<intptr_t>(arg));
  handle(fd);
  close(fd);
  return nullptr;
}

// ---------- startup ----------

void usage(const char* argv0) {
  std::fprintf(stderr,
    "usage: %s [--host 127.0.0.1] [--port 8731] [--model PATH] [--vad PATH] [--threads N] [--self-test]\n"
    "  models default to $TINYASR_MODEL / $TINYASR_VAD (required)\n",
    argv0);
}

bool self_test(const std::string& model, const std::string& vad) {
  char err[512] = {0};
  tinyasr_models* m = tinyasr_load_file(model.c_str(), vad.c_str(), err, sizeof err);
  if (!m) {
    std::fprintf(stderr, "tinyasr self-test: load failed: %s\n", err);
    return false;
  }
  uint32_t version = tinyasr_version();
  std::fprintf(stderr, "tinyasr self-test: version=%u languages=%u\n", version, tinyasr_lang_count(m));
  // push half a second of digital silence through the file API: must not crash and must terminate
  tinyasr_file* f = tinyasr_file_new(m, "fa", 0, err, sizeof err);
  if (!f) {
    std::fprintf(stderr, "tinyasr self-test: session failed: %s\n", err);
    tinyasr_free(m);
    return false;
  }
  std::vector<float> silence(8000, 0.0f);
  tinyasr_file_push(f, silence.data(), silence.size());
  tinyasr_file_finish(f);
  while (tinyasr_file_next(f)) {}
  tinyasr_file_free(f);
  tinyasr_free(m);
  std::fprintf(stderr, "TINYASR_SELF_TEST_OK\n");
  return true;
}

} // namespace

int main(int argc, char** argv) {
  std::string host = "127.0.0.1";
  int port = 8731;
  std::string model = std::getenv("TINYASR_MODEL") ? std::getenv("TINYASR_MODEL") : "";
  std::string vad = std::getenv("TINYASR_VAD") ? std::getenv("TINYASR_VAD") : "";
  uint32_t threads = std::getenv("TINYASR_THREADS") ? static_cast<uint32_t>(std::atoi(std::getenv("TINYASR_THREADS"))) : 4;
  bool test = false;

  for (int i = 1; i < argc; i++) {
    std::string arg = argv[i];
    auto next = [&]() { return i + 1 < argc ? argv[++i] : nullptr; };
    if (arg == "--host") { const char* v = next(); if (v) host = v; }
    else if (arg == "--port") { const char* v = next(); if (v) port = std::atoi(v); }
    else if (arg == "--model") { const char* v = next(); if (v) model = v; }
    else if (arg == "--vad") { const char* v = next(); if (v) vad = v; }
    else if (arg == "--threads") { const char* v = next(); if (v) threads = static_cast<uint32_t>(std::atoi(v)); }
    else if (arg == "--self-test") test = true;
    else if (arg == "--help" || arg == "-h") { usage(argv[0]); return 0; }
  }
  if (const char* envPort = std::getenv("TINYASR_PORT")) port = std::atoi(envPort);

  if (model.empty() || vad.empty()) {
    usage(argv[0]);
    std::fprintf(stderr, "tinyasr-httpd: --model and --vad are required\n");
    return 2;
  }
  if (test) return self_test(model, vad) ? 0 : 1;

  char err[512] = {0};
  g_engine.models = tinyasr_load_file(model.c_str(), vad.c_str(), err, sizeof err);
  if (!g_engine.models) {
    std::fprintf(stderr, "[tinyasr-httpd] failed to load model: %s\n", err);
    return 1;
  }
  g_engine.modelPath = model;
  g_engine.vadPath = vad;
  g_engine.threads = threads;
  tinyasr_set_threads(g_engine.models, threads);

  // does the Persian model know Persian? (it does; this fails loudly rather than serving garbage)
  bool fa = false;
  for (uint32_t i = 0, n = tinyasr_lang_count(g_engine.models); i < n; i++) {
    const char* lang = tinyasr_lang(g_engine.models, i);
    if (lang && std::strcmp(lang, "fa") == 0) fa = true;
  }
  if (!fa) std::fprintf(stderr, "[tinyasr-httpd] warning: loaded model does not list 'fa' — /transcribe?lang=fa will be rejected\n");

  int server = socket(AF_INET, SOCK_STREAM, 0);
  if (server < 0) { std::fprintf(stderr, "socket: %s\n", std::strerror(errno)); return 1; }
  int one = 1;
  setsockopt(server, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  if (inet_pton(AF_INET, host.c_str(), &addr.sin_addr) != 1) { std::fprintf(stderr, "bad --host\n"); return 2; }
  addr.sin_port = htons(static_cast<uint16_t>(port));
  if (bind(server, reinterpret_cast<sockaddr*>(&addr), sizeof addr) < 0) { std::fprintf(stderr, "bind: %s\n", std::strerror(errno)); return 1; }
  if (listen(server, 16) < 0) { std::fprintf(stderr, "listen: %s\n", std::strerror(errno)); return 1; }
  std::fprintf(stderr, "[tinyasr-httpd] v%s listening on http://%s:%d (model %s)\n", kVersion, host.c_str(), port, model.c_str());

  for (;;) {
    int fd = accept(server, nullptr, nullptr);
    if (fd < 0) { if (errno == EINTR) continue; break; }
    // one inference at a time inside; connections may queue
    std::thread(connection_thread, reinterpret_cast<void*>(static_cast<intptr_t>(fd))).detach();
  }
  return 0;
}
