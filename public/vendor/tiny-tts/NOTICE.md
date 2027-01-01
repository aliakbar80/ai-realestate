# tiny-tts vendor attribution

This directory bundles [tiny-ava v2](https://github.com/mallahyari/tiny-ava) (browser TTS) and its
runtime dependencies, adapted to run from this site's own origin.

**Powered by tiny-ava (Mehdi Allahyari / OncillaAI).**

- Original model: [mehdi-hf/tiny-ava](https://huggingface.co/mehdi-hf/tiny-ava) (model card & weights)
- Original source: [github.com/mallahyari/tiny-ava](https://github.com/mallahyari/tiny-ava)

Licensing (as stated by the authors):

- **tiny-ava v2 model weights** (`tiny-ava-v2.onnx`, `g2p_encoder.onnx`, `g2p_decoder.onnx`, `lexicon_en.tsv`):
  **CC BY 4.0** — free for personal, research and commercial use with attribution (the line above plus
  the model-card link). Persian G2P model (`persian-g2p-tiny`) is MIT; the English lexicon derives from
  open CMU-style resources bundled by the authors.
- **tiny-ava code** (`worker.js`, adapted from `demo/worker.js`): **Apache-2.0** — see `LICENSE` in this
  directory. Modifications for this app: model URLs point at same-origin `/models/tiny-tts/`, the ONNX
  Runtime Web is served from this directory instead of a CDN, the Cache Storage name is `tiny-tts-models-v1`,
  and an optional `ready_ms` stat is reported. Everything else (normalization, G2P pipeline, tokenizer,
  inference parameters) is the upstream implementation.
- **ONNX Runtime Web** (`ort.wasm.min.js`, `ort-wasm-simd-threaded.wasm`), v1.20.1:
  MIT — Copyright (c) Microsoft Corporation. Package: `onnxruntime-web` on the npm registry.

The model files are **not** committed to this repository; `scripts/download-tinytts-model.mjs` fetches
them at build time into `public/models/tiny-tts/` and verifies SHA-256 pins. They are served same-origin
with long-lived cache headers and are additionally held in the browser's Cache Storage after first use.
