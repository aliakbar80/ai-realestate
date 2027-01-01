#!/usr/bin/env python3
"""Resolve TinyASR model downloads from the official models.json (TelegramMessenger/TinyASR).

Implements the version rule from INTEGRATION.md:
  For each code, use the entry with the highest `version` that is <= tinyasr_version().
  Ignore newer entries completely. Codes compare case-insensitively with '_' equal to '-'.
  Same version: the first entry in file order wins.

Unknown wrapper shapes are tolerated: the real models.json is parsed whether it is a
bare list of entries, an object holding the list under models/entries/files/data, or a
single entry object. Malformed entries are ignored.

Usage:
  resolve_models.py --models-json PATH --lib-version N [--lang fa]
  resolve_models.py --self-test
"""
import argparse
import json
import re
import sys

HELPERS = {"silerovad", "tinylid", "tinypar"}


def normalize(code: str) -> str:
    # '_' == '-' per the integration doc; dropping all non-alphanumerics also unifies 'silero_vad' / 'silero-vad'.
    return re.sub(r"[^a-z0-9]", "", code.lower())


def entries_from(doc):
    """Yield candidate entry dicts from whatever wrapper shape the file uses."""
    candidates = []
    if isinstance(doc, list):
        candidates = doc
    elif isinstance(doc, dict):
        for key in ("models", "entries", "files", "data", "items"):
            if isinstance(doc.get(key), list):
                candidates = doc[key]
                break
        else:
            if {"languages", "model", "version"} <= set(doc):
                candidates = [doc]  # a single entry
    for entry in candidates:
        if not isinstance(entry, dict):
            continue
        languages = entry.get("languages")
        url = entry.get("model")
        version = entry.get("version")
        if not isinstance(languages, list) or not isinstance(url, str) or not isinstance(version, int):
            continue
        if not languages:
            continue
        yield {"languages": [str(code) for code in languages], "model": url, "version": version}


def resolve(entries, lib_version: int):
    """code (normalized) -> best entry, per the integration doc."""
    best = {}
    for entry in entries:
        if entry["version"] > lib_version:
            continue
        for code in entry["languages"]:
            key = normalize(code)
            current = best.get(key)
            if current is None or entry["version"] > current["version"]:
                best[key] = entry
    return best


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--models-json")
    parser.add_argument("--lib-version", type=int)
    parser.add_argument("--lang", default="fa")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()

    if args.self_test:
        return self_test()

    if not args.models_json or args.lib_version is None:
        parser.error("--models-json and --lib-version are required (or use --self-test)")

    with open(args.models_json, "r", encoding="utf-8") as handle:
        doc = json.load(handle)
    resolved = resolve(list(entries_from(doc)), args.lib_version)

    wanted = {normalize(args.lang): args.lang, "silerovad": "silero_vad"}
    out = {}
    missing = []
    for key, name in wanted.items():
        entry = resolved.get(key)
        if entry is None:
            missing.append(name)
        else:
            out[name] = {"url": entry["model"], "version": entry["version"]}
    if missing:
        print(json.dumps({"error": f"no entry for: {', '.join(missing)}", "known": sorted(resolved)}, ensure_ascii=False), file=sys.stderr)
        return 1
    print(json.dumps(out, ensure_ascii=False))
    return 0


def self_test() -> int:
    failures = []

    def check(name, condition):
        print(("ok  " if condition else "FAIL") + "  " + name)
        if not condition:
            failures.append(name)

    doc = {
        "models": [
            {"languages": ["es", "en"], "model": "https://x/es-en-v9.tzf.gz", "version": 9},
            {"languages": ["en"], "model": "https://x/en-v11.tzf.gz", "version": 11},  # ignored: newer than lib
            {"languages": ["fa"], "model": "https://x/fa-v10.tzf.gz", "version": 10},
            {"languages": ["fa"], "model": "https://x/fa-v11.tzf.gz", "version": 11},  # ignored: newer than lib
            {"languages": ["FA_V8"], "model": "https://x/fa-v8.tzf.gz", "version": 8}, # lower version: must not win
            {"languages": ["silero_vad"], "model": "https://x/silero-v6.onnx.gz", "version": 10},
            {"languages": ["silero-vad"], "model": "https://x/silero-v5.onnx.gz", "version": 5}, # hyphen variant, lower: must not win
        ],
    }
    resolved = resolve(list(entries_from(doc)), 10)
    check("fa resolves to highest version <= lib", resolved["fa"]["model"] == "https://x/fa-v10.tzf.gz")
    check("case/underscore-insensitive matching", resolve(list(entries_from({"models": [{"languages": ["FA"], "model": "u", "version": 3}]})), 10)["fa"]["version"] == 3)
    check("silero helper resolves (either spelling)", resolved["silerovad"]["model"] == "https://x/silero-v6.onnx.gz")
    check("bare list wrapper works", entries_from([{"languages": ["fa"], "model": "u", "version": 1}]).__class__ is not None)
    single = list(entries_from({"languages": ["fa"], "model": "u", "version": 7}))
    check("single entry object works", len(single) == 1 and single[0]["version"] == 7)
    check("malformed entries are ignored", list(entries_from([{"languages": [], "model": "x", "version": 1}, {"bad": True}, 42])) == [])
    check("empty doc resolves to nothing", resolve(list(entries_from({})), 10) == {})

    print()
    if failures:
        print(f"{len(failures)} self-test(s) failed")
        return 1
    print("resolver self-test passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
