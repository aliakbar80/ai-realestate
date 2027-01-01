#!/usr/bin/env bash
# Idempotent installer for the TinyASR speech engine (Persian model + Silero VAD).
#
# What it does, in order, touching nothing that is already valid:
#   1. locks against concurrent deploys (flock)
#   2. checks/creates the engine (pinned git ref of dkaraush/tinyasr) and builds it if needed
#   3. probes tinyasr_version() from the built library (never guessed from the tag)
#   4. downloads the Persian model + Silero VAD from the official models.json,
#      resolving versions per upstream's rule (highest version <= tinyasr_version())
#   5. verifies SHA-256 (trust-on-first-use: recorded in $TINYASR_HOME/state.json,
#      enforced on every later run; mismatch → re-download once → fail loudly)
#   6. builds services/tinyasr-httpd (the HTTP adapter) against the built library
#   7. proves the engine loads model+VAD (--self-test), then (with sudo) installs
#      the systemd unit and restarts ONLY when something actually changed
#
# Modes:  (default) install/repair   --check-only  verify and exit 0/1   --force  reinstall everything
# Never downloads models on a healthy install; never overwrites a valid engine build.
set -euo pipefail

TINYASR_HOME="${TINYASR_HOME:-/opt/tinyasr}"
ENGINE_REPO="${TINYASR_ENGINE_REPO:-https://github.com/dkaraush/tinyasr.git}"
ENGINE_REF="${TINYASR_ENGINE_REF:-82df8aaa266baacd80f54f80459028dd24e55b31}" # main @ 2027-01-01 (API v10)
LANG_CODE="${TINYASR_LANG:-fa}"
PORT="${TINYASR_PORT:-8731}"
THREADS="${TINYASR_THREADS:-$(nproc 2>/dev/null || echo 4)}"
MODELS_JSON_URL="${TINYASR_MODELS_JSON:-https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models.json}"
MODELS_FALLBACK_BASE="${TINYASR_MODELS_FALLBACK_BASE:-https://github.com/dkaraush/tinyasr/raw/$ENGINE_REF/models}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

MODE="install"
case "${1:-}" in
  --check-only) MODE="check" ;;
  --force) MODE="force" ;;
  "") ;;
  *) echo "usage: $0 [--check-only|--force]" >&2; exit 2 ;;
esac

ENGINE_DIR="$TINYASR_HOME/engine"
MODELS_DIR="$TINYASR_HOME/models"
BIN_DIR="$TINYASR_HOME/bin"
STATE_FILE="$TINYASR_HOME/state.json"
MODEL_FILE="$MODELS_DIR/${LANG_CODE}.tzf"
VAD_FILE="$MODELS_DIR/silero_vad.onnx"
HTTPD_BIN="$BIN_DIR/tinyasr-httpd"

say() { printf '%s\n' "$*"; }
have() { command -v "$1" >/dev/null 2>&1; }
file_sha() { sha256sum "$1" | cut -d' ' -f1; }

mkdir -p "$ENGINE_DIR" "$MODELS_DIR" "$BIN_DIR"

# ─── 0) concurrency guard ───
exec 9>"$TINYASR_HOME/.install.lock"
flock -w 900 9 || { echo "another deploy holds $TINYASR_HOME/.install.lock" >&2; exit 1; }

CHANGED=0

# ─── report helpers ───
summary() {
  {
    echo "## TinyASR deployment summary"
    echo "- mode: $MODE"
    echo "- engine ref: $ENGINE_REF"
    echo "- engine version (probe): ${LIB_VERSION:-unknown}"
    echo "- installation: ${1}"
    echo "- Persian model ($LANG_CODE): ${2}"
    echo "- Silero VAD: ${3}"
    echo "- self-test: ${4}"
    echo "- service: ${5}"
  } | tee -a "${GITHUB_STEP_SUMMARY:-/dev/stdout}" >/dev/null
}

# ─── check-only ───
if [ "$MODE" = "check" ]; then
  ok=1
  [ -f "$ENGINE_DIR/.built-$ENGINE_REF" ] && [ -f "$ENGINE_DIR/target/release/libtinyasr.a" ] && echo "engine: ok ($ENGINE_REF)" || { echo "engine: MISSING"; ok=0; }
  [ -f "$MODEL_FILE" ] && echo "model: ok ($MODEL_FILE)" || { echo "model: MISSING"; ok=0; }
  [ -f "$VAD_FILE" ] && echo "vad: ok ($VAD_FILE)" || { echo "vad: MISSING"; ok=0; }
  if [ -x "$HTTPD_BIN" ] && [ "$ok" = 1 ]; then
    if "$HTTPD_BIN" --self-test --model "$MODEL_FILE" --vad "$VAD_FILE" >/dev/null 2>&1; then
      echo "self-test: TINYASR_SELF_TEST_OK"
    else
      echo "self-test: FAILED (engine cannot load the model)"; ok=0
    fi
  fi
  exit $((1 - ok))
fi

# ─── 1) engine ───
if ! have git || ! have curl || ! have python3; then
  echo "missing required tools: git, curl, python3" >&2; exit 1
fi
if [ "$MODE" = "force" ] || [ ! -f "$ENGINE_DIR/.built-$ENGINE_REF" ] || [ ! -f "$ENGINE_DIR/target/release/libtinyasr.a" ]; then
  if [ ! -d "$ENGINE_DIR/.git" ]; then
    say "engine: cloning $ENGINE_REPO"
    git clone "$ENGINE_REPO" "$ENGINE_DIR"
  fi
  say "engine: fetching and checking out $ENGINE_REF"
  git -C "$ENGINE_DIR" fetch origin
  git -C "$ENGINE_DIR" checkout --force "$ENGINE_REF"
  if ! have cargo; then
    echo "cargo is required to build the engine (Rust ≥ 1.85 for edition 2024). Install rustup first." >&2; exit 1
  fi
  say "engine: building libtinyasr.a (release, c-api) — one time per ref"
  (cd "$ENGINE_DIR" && cargo build --release --features c-api)
  touch "$ENGINE_DIR/.built-$ENGINE_REF"
  CHANGED=1
else
  say "engine: valid build for $ENGINE_REF present — SKIP"
fi

# ─── 2) probe tinyasr_version() from the built library ───
probe_dir="$TINYASR_HOME/.probe"
mkdir -p "$probe_dir"
cat > "$probe_dir/probe.c" <<'EOF'
#include <stdint.h>
#include <stdio.h>
extern uint32_t tinyasr_version(void);
int main(void) { printf("%u", tinyasr_version()); return 0; }
EOF
"${CXX:-g++}" -I"$ENGINE_DIR/include" "$probe_dir/probe.c" "$ENGINE_DIR/target/release/libtinyasr.a" -lpthread -ldl -lm -o "$probe_dir/probe"
LIB_VERSION="$("$probe_dir/probe")"
say "engine: tinyasr_version() = $LIB_VERSION"

# ─── 3) models.json (cached 24h; offline-tolerant when files already exist) ───
models_json="$MODELS_DIR/models.json"
if [ ! -f "$models_json" ] || [ $(( $(date +%s) - $(stat -c %Y "$models_json") )) -gt 86400 ]; then
  if curl -fsSL --retry 3 --connect-timeout 10 -o "$models_json.tmp" "$MODELS_JSON_URL"; then
    mv "$models_json.tmp" "$models_json"
  else
    rm -f "$models_json.tmp"
    if [ -f "$MODEL_FILE" ] && [ -f "$VAD_FILE" ]; then
      say "models.json unreachable — keeping the already-installed files"
    else
      echo "cannot fetch $MODELS_JSON_URL and no local model files exist" >&2; exit 1
    fi
  fi
fi

# ─── 4) resolve per upstream's version rule ───
resolved="$(python3 "$REPO_ROOT/scripts/lib/resolve_models.py" --models-json "$models_json" --lib-version "$LIB_VERSION" --lang "$LANG_CODE")"
say "models: $resolved"
fa_url="$(python3 -c "import json,sys; print(json.loads(sys.argv[1])['fa']['url'])" "$resolved")"
vad_url="$(python3 -c "import json,sys; print(json.loads(sys.argv[1])['silero_vad']['url'])" "$resolved")"
fa_version="$(python3 -c "import json,sys; print(json.loads(sys.argv[1])['fa']['version'])" "$resolved")"
vad_version="$(python3 -c "import json,sys; print(json.loads(sys.argv[1])['silero_vad']['version'])" "$resolved")"

# ─── 5) download + SHA-256 (trust-on-first-use, enforced afterwards) ───
state_get() { # dotted key, e.g. files.fa.tzf.sha256 — empty when absent
  python3 - "$STATE_FILE" "$1" <<'EOF'
import json, sys
try:
    with open(sys.argv[1]) as fh: d = json.load(fh)
except Exception:
    sys.exit(0)
cur = d
for part in sys.argv[2].split("."):
    if not isinstance(cur, dict) or part not in cur:
        sys.exit(0)
    cur = cur[part]
print(cur if not isinstance(cur, (dict, list)) else json.dumps(cur))
EOF
}
state_put() { # name sha url version bytes
  python3 - "$STATE_FILE" "$1" "$2" "$3" "$4" "$5" <<'EOF'
import json, sys, os
path, name, sha, url, version, bytes_ = sys.argv[1:]
try:
    with open(path) as fh: d = json.load(fh)
except Exception:
    d = {}
d.setdefault("files", {})[name] = {"sha256": sha, "url": url, "modelVersion": int(version), "bytes": int(bytes_)}
tmp = path + ".tmp"
with open(tmp, "w") as fh: json.dump(d, fh, ensure_ascii=False, indent=2)
os.replace(tmp, path)
EOF
}
download_and_unpack() { # url candidate_path min_bytes [fallback_url]  — candidate holds the final bytes
  local url="$1" candidate="$2" min_bytes="$3" fallback="${4:-}"
  mkdir -p "$MODELS_DIR/.download"
  local raw="$MODELS_DIR/.download/raw.part"
  if ! curl -fL --retry 3 --connect-timeout 15 -o "$raw" "$url"; then
    if [ -n "$fallback" ]; then
      say "primary download failed for $(basename "$url") — trying $fallback"
      curl -fL --retry 3 --connect-timeout 15 -o "$raw" "$fallback" || { echo "fallback download failed for $fallback" >&2; return 1; }
    else
      return 1
    fi
  fi
  local bytes; bytes=$(stat -c %s "$raw")
  [ "$bytes" -ge "$min_bytes" ] || { echo "download too small ($bytes bytes) for $url" >&2; rm -f "$raw"; return 1; }
  if [ "$(head -c2 "$raw" | od -An -tx1 | tr -d ' \n')" = "1f8b" ]; then
    gunzip -c "$raw" > "$candidate"
  else
    mv "$raw" "$candidate"
  fi
  rm -f "$raw"
}
fetch_model() { # final_name min_bytes url state_name version
  local name="$1" min_bytes="$2" url="$3" state_name="$4" version="$5"
  local final="$MODELS_DIR/$name"
  local recorded; recorded="$(state_get "files.${state_name}.sha256")"
  if [ -f "$final" ] && [ -n "$recorded" ] && [ "$(file_sha "$final")" = "$recorded" ]; then
    say "$state_name: present and SHA-256 matches — SKIP"
    return 0
  fi
  mkdir -p "$MODELS_DIR/.download"
  local candidate="$MODELS_DIR/.download/$name.candidate"
  local attempt
  for attempt in 1 2; do
    say "$state_name: downloading (attempt $attempt)"
    download_and_unpack "$url" "$candidate" "$min_bytes" "$MODELS_FALLBACK_BASE/$(basename "$url")" || { rm -f "$candidate"; [ "$attempt" = 2 ] && exit 1; continue; }
    local sha; sha="$(file_sha "$candidate")"
    if [ -z "$recorded" ] || [ "$recorded" = "$sha" ]; then
      state_put "$state_name" "$sha" "$url" "$version" "$(stat -c %s "$candidate")"
      mv "$candidate" "$final"
      chmod 644 "$final"
      CHANGED=1
      return 0
    fi
    say "WARNING: $state_name SHA-256 changed vs state.json (attempt $attempt)"
    rm -f "$candidate"
  done
  echo "$state_name: SHA-256 does not match the recorded fingerprint; refusing to install" >&2
  exit 1
}
fetch_model "${LANG_CODE}.tzf" 1000000 "$fa_url" "${LANG_CODE}.tzf" "$fa_version"
fetch_model "silero_vad.onnx" 100000 "$vad_url" "silero_vad.onnx" "$vad_version"

# ─── 6) sidecar (HTTP adapter) ───
need_rebuild=0
[ ! -x "$HTTPD_BIN" ] && need_rebuild=1
if [ "$CHANGED" = 1 ] || [ "$need_rebuild" = 1 ] || [ "$MODE" = "force" ]; then
  say "sidecar: building tinyasr-httpd"
  mkdir -p "$BIN_DIR"
  "${CXX:-g++}" -O2 -std=c++17 -Wall -I"$ENGINE_DIR/include" \
    "$REPO_ROOT/services/tinyasr-httpd/main.cpp" \
    "$ENGINE_DIR/target/release/libtinyasr.a" \
    -lpthread -ldl -lm -o "$HTTPD_BIN.tmp"
  mv "$HTTPD_BIN.tmp" "$HTTPD_BIN"
  chmod 755 "$HTTPD_BIN"
  CHANGED=1
else
  say "sidecar: binary present — SKIP"
fi

# ─── 7) prove the engine loads the model ───
if ! "$HTTPD_BIN" --self-test --model "$MODEL_FILE" --vad "$VAD_FILE"; then
  echo "self-test failed — engine cannot load the Persian model + VAD" >&2
  summary "INSTALLED-BUT-BROKEN" "downloaded" "downloaded" "FAILED" "not restarted"
  exit 1
fi
say "self-test: TINYASR_SELF_TEST_OK"

# persist install metadata
python3 - "$STATE_FILE" "$ENGINE_REF" "$LIB_VERSION" <<'EOF'
import json, sys, datetime
path, ref, version = sys.argv[1:]
try:
    with open(path) as fh: state = json.load(fh)
except Exception:
    state = {}
state["engineRef"] = ref
state["engineVersion"] = int(version)
state["installedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
state["language"] = "fa"
state["port"] = int("8731")
with open(path, "w") as fh: json.dump(state, fh, ensure_ascii=False, indent=2)
EOF

# ─── 8) systemd (only with passwordless sudo; otherwise print the exact steps) ───
SERVICE="tinyasr-httpd.service"
UNIT="/etc/systemd/system/$SERVICE"
svc_status="not installed (no sudo)"
if have systemctl && sudo -n true 2>/dev/null; then
  if id tinyasr >/dev/null 2>&1; then :; else sudo useradd --system --no-create-home --shell /usr/sbin/nologin tinyasr; fi
  sudo chown -R tinyasr:tinyasr "$TINYASR_HOME"
  rendered="$(python3 - "$REPO_ROOT/services/tinyasr-httpd/tinyasr-httpd.service" "$TINYASR_HOME" "$PORT" "$THREADS" "$LANG_CODE" <<'EOF'
import sys
path, home, port, threads, lang = sys.argv[1:]
text = open(path).read()
text = text.replace("@TINYASR_HOME@", home).replace("@PORT@", port).replace("@THREADS@", threads).replace("@LANG@", lang)
sys.stdout.write(text)
EOF
)"
  if [ ! -f "$UNIT" ] || [ "$(cat "$UNIT" 2>/dev/null)" != "$rendered" ] || [ "$CHANGED" = 1 ]; then
    echo "$rendered" | sudo tee "$UNIT" >/dev/null
    sudo systemctl daemon-reload
    sudo systemctl enable "$SERVICE" >/dev/null 2>&1 || true
    sudo systemctl restart "$SERVICE"
    svc_status="restarted ($SERVICE)"
  else
    systemctl is-active --quiet "$SERVICE" && svc_status="already active — not restarted (nothing changed)" || { sudo systemctl restart "$SERVICE"; svc_status="was down — restarted"; }
  fi
  # post-deploy health check
  ok=0
  for _ in $(seq 1 30); do
    if curl -fsS --connect-timeout 2 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then ok=1; break; fi
    sleep 1
  done
  [ "$ok" = 1 ] && svc_status="$svc_status; health OK" || svc_status="$svc_status; HEALTH CHECK FAILED"
  [ "$ok" = 1 ] || exit 1
else
  say "systemctl/sudo not available — service unit not installed. Manual steps:"
  say "  sudo install -m 644 services/tinyasr-httpd/tinyasr-httpd.service /etc/systemd/system/tinyasr-httpd.service"
  say "  (replace @TINYASR_HOME@ @PORT@ @THREADS@ @LANG@ first)"
  say "  sudo systemctl daemon-reload && sudo systemctl enable --now tinyasr-httpd"
fi

summary "$([ "$CHANGED" = 1 ] && echo INSTALLED/UPDATED || echo SKIPPED-valid)" "$([ -f "$MODEL_FILE" ] && echo present || echo MISSING)" "$([ -f "$VAD_FILE" ] && echo present || echo MISSING)" "TINYASR_SELF_TEST_OK" "$svc_status"
exit 0
