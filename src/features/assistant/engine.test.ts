import { describe, expect, it } from "vitest";
import { DEMO_PROFILE } from "@/mocks/seed";
import { installment, monthsToSave, rentConversion } from "./calculators";
import { matchAreas, scenarioBlock } from "./engine";
import { parseAmounts, parseBudget, parseMonths } from "./parse";
import { chooseTools } from "./router";
import { runTool, TOOLS, toolDefinitions } from "./tools";

describe("assistant engine", () => {
  it("routes a question to the right tool", () => {
    const tool = (text: string) => chooseTools(text)[0]?.name;
    expect(tool("کدام محله به بودجه‌ام می‌خورد؟")).toBe("find_areas");
    expect(tool("۵ میلیارد دارم، بخشی طلاست")).toBe("buying_power");
    expect(tool("طلا را نگه دارم یا ملک بخرم؟")).toBe("scenarios");
    expect(tool("قسط وام ۸۰۰ میلیون ۵ ساله")).toBe("loan_calculator");
    expect(tool("رهن ۵۰۰ میلیون و اجاره ۱۰ میلیون")).toBe("rent_converter");
    expect(tool("۶۰ متر در هفت چنار چقدر می‌شود؟")).toBe("price_estimate");
    expect(tool("ماهی ۳۰ میلیون کنار بگذارم")).toBe("savings_plan");
  });

  it("every example question reaches its own tool", () => {
    for (const [name, tool] of Object.entries(TOOLS)) expect(chooseTools(tool.example)[0]?.name, tool.example).toBe(name);
  });

  it("reads typed numbers", () => {
    expect(parseAmounts("۳ میلیارد و ۵۰۰ میلیون").map((a) => a.value)).toEqual([3e9, 5e8]);
    expect(parseAmounts("۲ و نیم میلیارد")[0]?.value).toBe(2.5e9);
    expect(parseBudget("۳ میلیارد نقد و ۲ میلیارد طلا دارم")).toEqual({ cash: 3e9, gold: 2e9 });
    expect(parseMonths("۵ ساله")).toBe(60);
  });

  it("calculates instalments, saving time and rent conversion", () => {
    expect(installment(120_000_000, 0, 12).monthly).toBe(10_000_000);
    expect(installment(800_000_000, 23, 60).interest).toBeGreaterThan(0);
    expect(monthsToSave(100, 30)).toBe(4);
    expect(rentConversion(500_000_000, 10_000_000, 3).fullRent).toBe(25_000_000);
  });

  it("has 40 tools beyond the first 16, and each runs with and without numbers", () => {
    expect(Object.keys(TOOLS)).toHaveLength(56);
    for (const [name, tool] of Object.entries(TOOLS)) {
      const [call] = chooseTools(tool.example);
      expect(runTool(name, call!.args, { profile: null }), name).not.toBeNull();
      if (!tool.args.safeParse({}).success) continue;
      expect(JSON.stringify(runTool(name, {}, { profile: null })), name).not.toMatch(/NaN|Infinity|ناعدد|∞/);
    }
  });

  it("uses the numbers the user typed", () => {
    const value = (text: string) => {
      const [call] = chooseTools(text);
      const block = runTool(call!.name, call!.args, { profile: null })!.blocks[0]!;
      return block.kind === "result" ? block : null;
    };
    expect(value("پیش‌پرداخت ۲۰ درصد برای ۱۰ میلیارد")?.headline).toBe("۲ میلیارد تومان");
    expect(value("سهم دانگ من ۱ میلیارد و شریکم ۲ میلیارد")?.headline).toBe("۲ دانگ");
    expect(value("متری ۶۰ میلیون در جیحون گران است؟")?.caption).toBe("جیحون");
  });

  it("describes tools for a model and rejects bad calls", () => {
    expect(toolDefinitions()).toHaveLength(Object.keys(TOOLS).length);
    expect(runTool("delete_everything", {}, { profile: null })).toBeNull();
    expect(runTool("area_details", { area: "nowhere" }, { profile: null })).toBeNull();
  });

  it("puts affordable areas first and flags a budget that is too small", () => {
    const areas = matchAreas(3_500_000_000, 45);
    expect(areas.map((a) => a.fits)).toEqual([...areas.map((a) => a.fits)].sort((a, b) => Number(b) - Number(a)));
    expect(matchAreas(1_000_000_000, 45).every((a) => !a.fits)).toBe(true);
  });

  it("never reports less buying power for converting more", () => {
    const powers = scenarioBlock(DEMO_PROFILE).rows.map((r) => r.power);
    expect(powers).toEqual([...powers].sort((a, b) => a - b));
  });
});
