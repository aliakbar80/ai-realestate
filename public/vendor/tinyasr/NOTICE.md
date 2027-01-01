# Vendored: TinyASR WebAssembly recognizer

- Upstream: **dkaraush/tinyasr** — https://github.com/dkaraush/tinyasr
- Pinned commit: `82df8aaa266baacd80f54f80459028dd24e55b31` (2027-01-01)
- File: `tinyasr.wasm` (single-threaded build of the recognizer; imports only `env.now`, uses `memory` exported by the module)
- `worker.js` in this directory is melkara's own loader (single-threaded, offline File API); it mirrors the upstream demo in `web/index.html` of the same commit, reduced to full-file recognition.
- License: **Apache License 2.0** — see `LICENSE` in this directory.
- SHA-256 of `tinyasr.wasm`: `feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7`
  (verified in `scripts/download-tinyasr-model.mjs` on every build)

Not vendored here (downloaded at build time, `~/public/models/`, gitignored):
`fa.tzf.gz` (Persian model, 35.8 MB) and `silero_vad.onnx.gz` (Silero VAD, 1.9 MB),
SHA-256-pinned to the same commit in `scripts/download-tinyasr-model.mjs`.

The Persian model and VAD are architecture-independent data files from the same model store
(`huggingface.co/TelegramMessenger/TinyASR`), used under the terms published there;
they are not part of this repository.
