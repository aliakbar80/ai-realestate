const number = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });

export const faNumber = (value: number) => number.format(value);

/** Persian digits without grouping — for codes, ids and phone numbers. */
export const faDigits = (value: string | number) =>
  String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹".charAt(Number(d)));

/** Converts Persian / Arabic-Indic digits to ASCII so inputs can be parsed. */
export function toEnglishDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, ".")
    .replace(/[٬,]/g, "");
}

export const toman = (value: number) => `${integer.format(value)} تومان`;

/** Compact money: ۳٫۵ میلیارد تومان / ۳۰۰ میلیون تومان. */
export function money(value: number): string {
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${sign}${number.format(abs / 1_000_000_000)} میلیارد تومان`;
  if (abs >= 1_000_000) return `${sign}${number.format(abs / 1_000_000)} میلیون تومان`;
  return `${sign}${toman(abs)}`;
}

export function timeOfDay(iso: string): string {
  return new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function relativeDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(now) - start(date)) / 86_400_000);
  if (days === 0) return "امروز";
  if (days === 1) return "دیروز";
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long" }).format(date);
}

export function duration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return faDigits(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
}
