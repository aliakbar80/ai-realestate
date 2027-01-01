/**
 * Persian text → speakable text for tiny-ava's G2P front-end.
 *
 * The official in-browser demo feeds text through utf-8 bytes + the persian-g2p-tiny
 * ONNX model, which has no notion of numerals. The Android app normalizes numbers,
 * clock times, percentages and decimals to Persian words before phonemizing; this module
 * ports exactly that part of the official normalizer (android-app/.../PersianTextNormalizer.kt,
 * pinned at 188fd27c) to TypeScript. Numbers inside English spans are left alone
 * (e.g. "RTX 4090" stays as-is) — tiny-ava's English path is letter-driven.
 *
 * Persian characters، نیم‌فاصله and punctuation are handled by the worker itself
 * (NFC + Arabic→Persian letter folding); do not duplicate that here.
 */

const ONES = ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه"];
const TEENS = ["ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده"];
const TENS = ["", "ده", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"];
const HUNDREDS = ["", "صد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد"];

/** ۱۴۰۴ → 1404 (Persian and Arabic digits). */
export function toAsciiDigits(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code >= 0x06f0 && code <= 0x06f9) out += String(code - 0x06f0); // ۰-۹
    else if (code >= 0x0660 && code <= 0x0669) out += String(code - 0x0660); // ٠-٩
    else out += ch;
  }
  return out;
}

function threeDigitsToPersian(num: number): string {
  const h = Math.floor(num / 100);
  const r = num % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(HUNDREDS[h]!);
  if (r >= 10 && r <= 19) {
    parts.push(TEENS[r - 10]!);
  } else {
    const t = Math.floor(r / 10);
    const o = r % 10;
    if (t > 0) parts.push(TENS[t]!);
    if (o > 0) parts.push(ONES[o]!);
  }
  return parts.join(" و ");
}

/** 1404 → "هزار و چهارصد و چهار". */
export function intToPersian(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (n === 0) return "صفر";
  if (n < 0) return "منفی " + intToPersian(-n);
  const whole = Math.trunc(n);
  if (whole >= 1_000_000_000_000) {
    return [...String(whole)].map((d) => ONES[Number(d)] || "صفر").join(" ");
  }
  const scales = ["", "هزار", "میلیون", "میلیارد"];
  const parts: string[] = [];
  let rem = whole;
  let scaleIdx = 0;
  while (rem > 0) {
    const chunk = rem % 1000;
    if (chunk > 0) {
      const words = threeDigitsToPersian(chunk);
      const label = scales[scaleIdx]!;
      parts.push(label === "" ? words : chunk === 1 && scaleIdx === 1 ? "هزار" : `${words} ${label}`);
    }
    rem = Math.floor(rem / 1000);
    scaleIdx += 1;
  }
  return parts.reverse().join(" و ");
}

// Digit groups may touch Persian letters («سال۲۰۲۴») — they still convert, with padding spaces added
// («سال دو هزار و بیست و چهار»). Only digit-digit adjacency blocks a match.
const NOT_DIGIT_LEFT = String.raw`(?<![\p{N}])`;
const NOT_DIGIT_RIGHT = String.raw`(?![\p{N}])`;
const TIME_REGEX = new RegExp(`${NOT_DIGIT_LEFT}(\\d{1,2}):(\\d{2})${NOT_DIGIT_RIGHT}`, "gu");
const PERCENT_REGEX = /(\d+(?:[./٫]\d+)?)\s*[%٪]/gu;
const DECIMAL_REGEX = new RegExp(`${NOT_DIGIT_LEFT}(\\d+)[.٫](\\d+)${NOT_DIGIT_RIGHT}`, "gu");
const INTEGER_REGEX = new RegExp(`${NOT_DIGIT_LEFT}\\d+${NOT_DIGIT_RIGHT}`, "gu");
/** Thousands separators (٬ and ASCII ,) glued between digits: «۱٬۰۰۰٬۰۰۰» → 1000000. */
const THOUSANDS_REGEX = /(\d)[٬,](?=\d{3}\b)/gu;

/** Numbers, clock times, percentages and decimals in one Persian span → Persian words. */
export function faNumbersToWords(span: string): string {
  let s = toAsciiDigits(span).replace(THOUSANDS_REGEX, "$1");
  s = s.replace(TIME_REGEX, (m, h: string, min: string) => {
    const hour = Number(h);
    const minute = Number(min);
    if (hour > 24 || minute > 59) return m;
    const hourWords = intToPersian(hour);
    return ` ${minute === 0 ? hourWords : `${hourWords} و ${intToPersian(minute)} دقیقه`} `;
  });
  s = s.replace(PERCENT_REGEX, (_m, num: string) => {
    const norm = num.replace(/٫/g, ".").replace(/\//g, ".");
    const dot = norm.indexOf(".");
    const words =
      dot === -1
        ? intToPersian(Number(norm))
        : `${intToPersian(Number(norm.slice(0, dot)))} ممیز ${intToPersian(Number(norm.slice(dot + 1) || "0") || 0)}`;
    return ` ${words} درصد `;
  });
  s = s.replace(DECIMAL_REGEX, (_m, a: string, b: string) => ` ${intToPersian(Number(a))} ممیز ${intToPersian(Number(b))} `);
  s = s.replace(INTEGER_REGEX, (m) => ` ${m.length <= 12 ? intToPersian(Number(m)) : [...m].map((d) => ONES[Number(d)] || "صفر").join(" ")} `);
  return s.replace(/ {2,}/g, " ").trim();
}

const HAS_FA = /[\u0600-\u06FF]/;
const HAS_EN = /[A-Za-z]/;

/**
 * Expands numerals into Persian words inside Persian spans only.
 * English spans (and pure-ASCII tokens) pass through untouched.
 */
export function toSpeakableFa(text: string): string {
  if (!text) return "";
  if (!HAS_FA.test(text)) return text;
  return text
    .split(/(\s+)/)
    .map((token) => {
      if (!token || /^\s+$/.test(token)) return token;
      // Tokens with Latin letters (RTX, version 2's "version") go through the English G2P untouched.
      // Everything else — Persian words, digits, times, percents — is read the Persian way,
      // mirroring the official Android normalizer.
      if (HAS_EN.test(token) && !HAS_FA.test(token)) return token;
      return faNumbersToWords(token);
    })
    .join("");
}
