import { describe, expect, it } from "vitest";
import { faNumbersToWords, intToPersian, toAsciiDigits, toSpeakableFa } from "./tiny-tts-text";

describe("toAsciiDigits", () => {
  it("folds Persian and Arabic digits", () => {
    expect(toAsciiDigits("۱۴۰۴")).toBe("1404");
    expect(toAsciiDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(toAsciiDigits("سال ۱۴۰۴ و modern 123")).toBe("سال 1404 و modern 123");
  });
});

describe("intToPersian", () => {
  it("reads plain numbers the Persian way", () => {
    expect(intToPersian(0)).toBe("صفر");
    expect(intToPersian(7)).toBe("هفت");
    expect(intToPersian(25)).toBe("بیست و پنج");
    expect(intToPersian(115)).toBe("صد و پانزده");
    expect(intToPersian(1404)).toBe("هزار و چهارصد و چهار");
    expect(intToPersian(1000)).toBe("هزار");
    expect(intToPersian(1000000)).toBe("یک میلیون");
    expect(intToPersian(2500000)).toBe("دو میلیون و پانصد هزار");
  });
  it("reads very large numbers digit by digit", () => {
    expect(intToPersian(1234567890123)).toBe("یک دو سه چهار پنج شش هفت هشت نه صفر یک دو سه");
  });
});

describe("faNumbersToWords", () => {
  it("converts clock times", () => {
    expect(faNumbersToWords("۱۴:۳۰")).toBe("چهارده و سی دقیقه");
    expect(faNumbersToWords("9:00")).toBe("نه");
  });
  it("converts percentages", () => {
    expect(faNumbersToWords("۸۵٪")).toBe("هشتاد و پنج درصد");
    expect(faNumbersToWords("50%")).toBe("پنجاه درصد");
    expect(faNumbersToWords("۳/۵٪")).toBe("سه ممیز پنج درصد");
  });
  it("converts decimals (both separators)", () => {
    expect(faNumbersToWords("3.5")).toBe("سه ممیز پنج");
    expect(faNumbersToWords("۳٫۵")).toBe("سه ممیز پنج");
  });
  it("converts thousands with separators", () => {
    expect(faNumbersToWords("۱٬۰۰۰٬۰۰۰")).toBe("یک میلیون");
    expect(faNumbersToWords("85,000")).toBe("هشتاد و پنج هزار");
  });
  it("keeps glued latin alphanumerics intact", () => {
    expect(faNumbersToWords("سال۲۰۲۴")).toBe("سال دو هزار و بیست و چهار");
  });
});

describe("toSpeakableFa", () => {
  it("converts numbers in Persian spans", () => {
    expect(toSpeakableFa("قیمت امروز ۸۵٬۰۰۰ تومان است")).toBe("قیمت امروز هشتاد و پنج هزار تومان است");
    expect(toSpeakableFa("من ۲ کتاب دارم")).toBe("من دو کتاب دارم");
  });
  it("leaves digit-free English tokens alone; standalone numerals read Persian (like the Android normalizer)", () => {
    expect(toSpeakableFa("کارت گرافیک RTX بخریم")).toBe("کارت گرافیک RTX بخریم");
    expect(toSpeakableFa("کارت گرافیک RTX 4090 بخریم")).toBe("کارت گرافیک RTX چهار هزار و نود بخریم");
    expect(toSpeakableFa("پروژه version 2 شروع شد")).toBe("پروژه version دو شروع شد");
    expect(toSpeakableFa("RTX4090 را دیدیم")).toBe("RTX4090 را دیدیم");
  });
  it("handles Persian punctuation and نیم‌فاصله untouched", () => {
    expect(toSpeakableFa("سلام، حال شما چطور است؟")).toBe("سلام، حال شما چطور است؟");
    expect(toSpeakableFa("می‌خواهم بروم")).toBe("می‌خواهم بروم");
  });
  it("passes pure-English and empty text through", () => {
    expect(toSpeakableFa("hello world")).toBe("hello world");
    expect(toSpeakableFa("")).toBe("");
  });
  it("handles a realistic mixed sentence", () => {
    expect(toSpeakableFa("وام ۸۰۰ میلیون با نرخ ۲۳ درصد؛ قسط ماهانه ۲۲ میلیون می‌شود")).toBe(
      "وام هشتصد میلیون با نرخ بیست و سه درصد؛ قسط ماهانه بیست و دو میلیون می‌شود",
    );
  });
});
