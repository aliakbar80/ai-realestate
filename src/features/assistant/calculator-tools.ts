/**
 * Calculators. Every number is worked out here; a model only picks the tool and passes the numbers.
 * Missing numbers are replaced by samples and the answer says so.
 */
import { z } from "zod";
import { faNumber, money } from "@/lib/format";
import { AREAS, findArea } from "@/mocks/areas";
import type { ChatBlock } from "@/types";
import { installment } from "./calculators";
import { normalize, parseAmounts, parseMeters, parseMonths, parsePercent } from "./parse";
import { power, tool, type Tool, type ToolContext, type ToolGroup } from "./tool-kit";

type Values = Record<string, number | undefined>;
type Source = "percent" | "months" | "meters" | RegExp;

interface Result {
  headline: string;
  caption?: string;
  rows: [string, string][];
  note?: string;
  say: string;
}

interface Spec {
  group: ToolGroup;
  title: string;
  description: string;
  example: string;
  match: RegExp;
  /**
   * The numbers this tool takes. A RegExp means an amount of money introduced by those words
   * (`/./` takes the next unclaimed amount).
   */
  inputs: Record<string, Source>;
  /** Sample values for anything the user didn't say. */
  sample: Record<string, number>;
  compute: (v: Record<string, number>, context: ToolContext) => Result;
}

function extract(input: string, inputs: Spec["inputs"]) {
  const values: Values = {};
  const amounts = parseAmounts(input);
  for (const [name, source] of Object.entries(inputs)) {
    if (source === "percent") values[name] = parsePercent(input);
    else if (source === "months") values[name] = parseMonths(input);
    else if (source === "meters") values[name] = parseMeters(input);
    else {
      const index = amounts.findIndex((a) => source.test(a.before));
      if (index >= 0) values[name] = amounts.splice(index, 1)[0]!.value;
    }
  }
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
}

function calculator(spec: Spec): Tool {
  const shape = Object.fromEntries(Object.keys(spec.inputs).map((name) => [name, z.number().min(0).max(1e15).optional()]));
  return tool({
    group: spec.group,
    title: spec.title,
    description: spec.description,
    example: spec.example,
    activity: "در حال محاسبه…",
    match: spec.match,
    parse: (input) => extract(input, spec.inputs),
    args: z.object(shape),
    run: (args, context) => {
      const given = Object.fromEntries(Object.entries(args as Values).filter(([, v]) => v !== undefined && v > 0)) as Record<string, number>;
      const sample = Object.keys(spec.sample).some((name) => given[name] === undefined);
      const result = spec.compute({ ...spec.sample, ...given }, context);
      const block: ChatBlock = {
        kind: "result",
        title: spec.title,
        headline: result.headline,
        caption: result.caption,
        rows: result.rows.map(([label, value]) => ({ label, value })),
        note: [sample ? "بخشی از عددها نمونه است؛ عدد خودت را در پیام بنویس." : "", result.note ?? ""].filter(Boolean).join(" "),
        say: result.say,
      };
      return { blocks: [block] };
    },
  });
}

const M = 1_000_000;
const B = 1_000_000_000;
const percent = (n: number) => `${faNumber(Math.round(n * 10) / 10)}٪`;
const meters = (n: number) => `${faNumber(Math.floor(n))} متر`;
const months = (n: number) => `${faNumber(n)} ماه`;
const areaNamed = (input: string) => AREAS.find((a) => normalize(input).replace(/\s/g, "").includes(normalize(a.name).replace(/\s/g, "")));

/** Loan amount whose instalment equals `monthly`. */
const principalFor = (monthly: number, annual: number, n: number) => monthly / installment(1_000_000, annual, n).monthly * 1_000_000;

export const CALCULATOR_TOOLS: Record<string, Tool> = {
  price_per_meter: calculator({
    group: "محله و قیمت",
    title: "قیمت هر متر",
    description: "Price per square metre from total price and size.",
    example: "قیمت هر متر خانه ۶۵ متری ۵ میلیارد",
    match: /قیمت هر متر|متری چند/,
    inputs: { price: /./, size: "meters" },
    sample: { price: 5 * B, size: 65 },
    compute: ({ price, size }) => ({ headline: money(price! / size!), caption: "هر متر", rows: [["قیمت کل", money(price!)], ["متراژ", meters(size!)]], say: "این عدد را با آگهی‌های مشابه همان کوچه مقایسه کن، نه فقط میانگین محله." }),
  }),
  affordable_size: calculator({
    group: "محله و قیمت",
    title: "با پولم چند متر؟",
    description: "Size affordable with a budget at a given price per metre.",
    example: "با متری ۸۰ میلیون چند متر می‌توانم بخرم",
    match: /چند متر/,
    inputs: { perMeter: /متری/, budget: /./ },
    sample: { perMeter: 80 * M },
    compute: ({ perMeter, budget }, context) => {
      const total = budget ?? power(context).power;
      return { headline: meters(total / perMeter!), rows: [["بودجه", money(total)], ["قیمت هر متر", money(perMeter!)]], say: "هزینه‌های معامله را هم کنار بگذار؛ متراژ واقعی کمی کمتر می‌شود." };
    },
  }),
  listing_check: calculator({
    group: "محله و قیمت",
    title: "این آگهی گران است؟",
    description: "Compares a listing's price per metre with the area's sample range. Area is chosen from the text.",
    example: "متری ۹۰ میلیون در سلسبیل گران است؟",
    match: /گران (است|هست|نیست)|گرونه|می ارزه|منصفانه/,
    inputs: { perMeter: /متری/, areaIndex: /(?!)/ },
    sample: { perMeter: 90 * M, areaIndex: 1 },
    compute: ({ perMeter, areaIndex }) => {
      const area = AREAS[areaIndex! - 1] ?? AREAS[0]!;
      const middle = (area.pricePerMeterMin + area.pricePerMeterMax) / 2;
      const diff = ((perMeter! - middle) / middle) * 100;
      const verdict = perMeter! > area.pricePerMeterMax ? "بالاتر از بازه" : perMeter! < area.pricePerMeterMin ? "پایین‌تر از بازه" : "در بازهٔ محله";
      return { headline: verdict, caption: area.name, rows: [["قیمت آگهی", money(perMeter!)], ["بازه محله", `${money(area.pricePerMeterMin)} تا ${money(area.pricePerMeterMax)}`], ["اختلاف با میانه", percent(diff)]], note: "داده محله نمایشی است.", say: "قیمت بالاتر یا پایین‌تر دلیل می‌خواهد: سن بنا، طبقه، سند و امکانات را بپرس." };
    },
  }),
  negotiation_price: calculator({
    group: "خرید و بودجه",
    title: "قیمت بعد از تخفیف",
    description: "Price after a negotiated discount.",
    example: "تخفیف ۵ درصد روی ۶ میلیارد",
    match: /تخفیف|چانه زنی قیمت/,
    inputs: { price: /./, discount: "percent" },
    sample: { price: 6 * B, discount: 5 },
    compute: ({ price, discount }) => ({ headline: money(price! * (1 - discount! / 100)), rows: [["قیمت اعلامی", money(price!)], ["تخفیف", `${percent(discount!)} (${money((price! * discount!) / 100)})`]], say: "قبل از چانه زدن، سقف خودت را تعیین کن و از آن رد نشو." }),
  }),
  down_payment: calculator({
    group: "خرید و بودجه",
    title: "پیش‌پرداخت",
    description: "Down payment and remainder for a price and percent.",
    example: "پیش‌پرداخت ۳۰ درصد برای ۵ میلیارد",
    match: /پیش پرداخت|بیعانه/,
    inputs: { price: /./, share: "percent" },
    sample: { price: 5 * B, share: 30 },
    compute: ({ price, share }) => ({ headline: money((price! * share!) / 100), caption: "پیش‌پرداخت", rows: [["قیمت", money(price!)], ["مانده", money(price! * (1 - share! / 100))]], say: "پرداخت را مرحله‌ای و مشروط به تحویل مدارک در قرارداد بنویس." }),
  }),
  seller_installments: calculator({
    group: "وام و اقساط",
    title: "اقساط فروشنده",
    description: "Monthly amount when the seller or developer splits the remainder without interest.",
    example: "خرید ۴ میلیارد با نقد ۱ میلیارد و اقساط ۲۴ ماه",
    match: /اقساط .*ماه.*|خرید قسطی/,
    inputs: { down: /نقد|پیش/, price: /./, duration: "months" },
    sample: { price: 4 * B, down: B, duration: 24 },
    compute: ({ price, down, duration }) => {
      const rest = Math.max(0, price! - down!);
      return { headline: money(rest / duration!), caption: "در ماه", rows: [["قیمت", money(price!)], ["پرداخت نقدی", money(down!)], ["مانده", money(rest)], ["مدت", months(duration!)]], note: "بدون سود فروشنده.", say: "بپرس قیمت قسطی با نقدی چقدر فرق دارد و تأخیر چه جریمه‌ای دارد." };
    },
  }),
  max_loan: calculator({
    group: "وام و اقساط",
    title: "سقف وام با درآمدم",
    description: "Largest loan whose instalment stays within a share of income.",
    example: "با درآمد ۶۰ میلیون چقدر وام می‌توانم بگیرم",
    match: /چقدر وام|سقف وام/,
    inputs: { income: /درآمد|حقوق/, annual: "percent", duration: "months" },
    sample: { income: 60 * M, annual: 23, duration: 60 },
    compute: ({ income, annual, duration }) => ({ headline: money(Math.round(principalFor(income! / 3, annual!, duration!) / M) * M), rows: [["درآمد ماهانه", money(income!)], ["قسط قابل تحمل (یک‌سوم)", money(income! / 3)], ["نرخ فرضی", percent(annual!)], ["مدت", months(duration!)]], say: "بانک سقف و شرایط خودش را دارد؛ این فقط توان بازپرداخت توست." }),
  }),
  income_needed: calculator({
    group: "وام و اقساط",
    title: "درآمد لازم برای وام",
    description: "Income needed so the instalment is one third of it.",
    example: "برای وام ۱ میلیارد چه درآمدی لازم است",
    match: /درآمد(ی)? لازم|چه درآمدی/,
    inputs: { amount: /وام/, annual: "percent", duration: "months" },
    sample: { amount: B, annual: 23, duration: 60 },
    compute: ({ amount, annual, duration }) => {
      const { monthly } = installment(amount!, annual!, duration!);
      return { headline: money(monthly * 3), caption: "درآمد ماهانه", rows: [["مبلغ وام", money(amount!)], ["قسط", money(monthly)], ["نرخ فرضی", percent(annual!)], ["مدت", months(duration!)]], say: "اگر درآمد کمتر است، مدت بیشتر یا وام کوچک‌تر را ببین." };
    },
  }),
  loan_terms: calculator({
    group: "وام و اقساط",
    title: "مقایسه مدت وام",
    description: "Instalment and total interest of one loan over several durations.",
    example: "مقایسه مدت وام ۸۰۰ میلیون",
    match: /مدت وام|وام چند ساله/,
    inputs: { amount: /وام/, annual: "percent" },
    sample: { amount: 800 * M, annual: 23 },
    compute: ({ amount, annual }) => {
      const rows = [36, 60, 120].map((n): [string, string] => {
        const r = installment(amount!, annual!, n);
        return [`${faNumber(n / 12)} ساله`, `ماهی ${money(r.monthly)} · سود ${money(r.interest)}`];
      });
      return { headline: money(amount!), caption: `نرخ فرضی ${percent(annual!)}`, rows, say: "مدت بیشتر قسط را کم می‌کند ولی سود کل را خیلی بالا می‌برد." };
    },
  }),
  early_payoff: calculator({
    group: "وام و اقساط",
    title: "پرداخت اضافه وام",
    description: "Effect of paying extra each month on loan duration and interest.",
    example: "اگر ماهی ۵ میلیون اضافه روی وام ۸۰۰ میلیون بدهم",
    match: /ماهی .*اضافه|اضافه .*وام|زودتر تسویه/,
    inputs: { extra: /ماهی|ماهانه/, amount: /وام/, annual: "percent", duration: "months" },
    sample: { extra: 5 * M, amount: 800 * M, annual: 23, duration: 60 },
    compute: ({ extra, amount, annual, duration }) => {
      const base = installment(amount!, annual!, duration!);
      let left = amount!, paid = 0, n = 0;
      while (left > 0 && n < 600) {
        const interest = (left * annual!) / 1200;
        left += interest - base.monthly - extra!;
        paid += interest;
        n += 1;
      }
      return { headline: months(n), caption: "زمان تسویه", rows: [["بدون پرداخت اضافه", months(duration!)], ["سود صرفه‌جویی‌شده", money(Math.max(0, base.interest - paid))], ["قسط + اضافه", money(base.monthly + extra!)]], say: "قبلش از بانک بپرس تسویه زودهنگام جریمه دارد یا سود را برمی‌گرداند." };
    },
  }),
  affordability: calculator({
    group: "وام و اقساط",
    title: "قسط به درآمدم می‌خورد؟",
    description: "Share of income taken by an instalment.",
    example: "قسط ۲۰ میلیون با درآمد ۵۰ میلیون مناسب است؟",
    match: /قسط .*درآمد/,
    inputs: { payment: /قسط/, income: /درآمد|حقوق/ },
    sample: { payment: 20 * M, income: 50 * M },
    compute: ({ payment, income }) => {
      const share = (payment! / income!) * 100;
      return { headline: share <= 33 ? "قابل تحمل" : share <= 50 ? "پرفشار" : "پرریسک", rows: [["سهم قسط از درآمد", percent(share)], ["باقی‌مانده درآمد", money(Math.max(0, income! - payment!))]], say: "قاعدهٔ سرانگشتی: قسط بیشتر از یک‌سوم درآمد نشود." };
    },
  }),
  monthly_housing: calculator({
    group: "خرید و بودجه",
    title: "هزینه ماهانه خانه",
    description: "Instalment plus building charge and bills.",
    example: "هزینه ماهانه با قسط ۱۵ میلیون و شارژ ۲ میلیون",
    match: /هزینه ماهانه/,
    inputs: { payment: /قسط/, charge: /شارژ/, bills: /قبض|قبوض/ },
    sample: { payment: 15 * M, charge: 2 * M, bills: 1.5 * M },
    compute: ({ payment, charge, bills }) => ({ headline: money(payment! + charge! + bills!), caption: "در ماه", rows: [["قسط", money(payment!)], ["شارژ", money(charge!)], ["قبوض", money(bills!)]], say: "هزینهٔ تعمیرات دوره‌ای را هم در بودجه ببین." }),
  }),
  emergency_fund: calculator({
    group: "خرید و بودجه",
    title: "ذخیره اضطراری",
    description: "Money to keep aside before buying: several months of expenses.",
    example: "ذخیره اضطراری با خرج ۳۰ میلیون",
    match: /ذخیره اضطراری|پول کنار دست/,
    inputs: { expense: /خرج|هزینه/, duration: "months" },
    sample: { expense: 30 * M, duration: 6 },
    compute: ({ expense, duration }) => ({ headline: money(expense! * duration!), rows: [["خرج ماهانه", money(expense!)], ["پوشش", months(duration!)]], say: "این پول را وارد خرید نکن؛ سه تا شش ماه خرج معمولاً حداقل است." }),
  }),
  shares: calculator({
    group: "خرید و بودجه",
    title: "خرید شریکی و دانگ",
    description: "Ownership in dang (sixths) from each partner's payment.",
    example: "سهم دانگ من ۲ میلیارد و شریکم ۳ میلیارد",
    match: /دانگ|شریک/,
    inputs: { mine: /من/, partner: /./ },
    sample: { mine: 2 * B, partner: 3 * B },
    compute: ({ mine, partner }) => {
      const dang = (mine! / (mine! + partner!)) * 6;
      return { headline: `${faNumber(dang)} دانگ`, caption: "سهم تو", rows: [["سهم شریک", `${faNumber(6 - dang)} دانگ`], ["جمع سرمایه", money(mine! + partner!)]], say: "سهم‌ها، خرج‌ها و شرط فروش را حتماً مکتوب کنید و در سند بیاورید." };
    },
  }),
  renovation_cost: calculator({
    group: "بازدید و اسباب‌کشی",
    title: "هزینه بازسازی",
    description: "Rough renovation cost from size and an assumed cost per metre.",
    example: "هزینه بازسازی ۷۰ متر",
    match: /بازسازی .*متر|هزینه بازسازی/,
    inputs: { size: "meters", perMeter: /متری/ },
    sample: { size: 70, perMeter: 8 * M },
    compute: ({ size, perMeter }) => ({ headline: money(size! * perMeter!), rows: [["سبک (رنگ و تعمیر)", money(size! * perMeter! * 0.4)], ["متوسط", money(size! * perMeter!)], ["کامل", money(size! * perMeter! * 2)]], note: "هزینه هر متر فرضی است.", say: "قبل از خرید خانهٔ کلنگی، از استادکار برآورد حضوری بگیر." }),
  }),
  rental_yield: calculator({
    group: "رهن، اجاره و سرمایه‌گذاری",
    title: "بازده اجاره",
    description: "Annual rent as a percent of price, and payback years.",
    example: "بازده اجاره خانه ۵ میلیارد با اجاره ۲۰ میلیون",
    match: /بازده/,
    inputs: { rent: /اجاره/, price: /./ },
    sample: { price: 5 * B, rent: 20 * M },
    compute: ({ price, rent }) => ({ headline: percent((rent! * 12 * 100) / price!), caption: "بازده سالانه اجاره", rows: [["اجاره سالانه", money(rent! * 12)], ["بازگشت سرمایه فقط از اجاره", `${faNumber(Math.round(price! / (rent! * 12)))} سال`]], say: "رشد قیمت ملک جداست و تضمینی ندارد؛ خالی ماندن و تعمیرات را هم کم کن." }),
  }),
  rent_or_buy: calculator({
    group: "رهن، اجاره و سرمایه‌گذاری",
    title: "اجاره یا خرید",
    description: "Compares yearly rent with the yearly cost of the money tied up by buying.",
    example: "اجاره کنم یا بخرم؟",
    match: /اجاره .*یا .*بخرم|خرید یا اجاره/,
    inputs: { rent: /اجاره/, price: /./, annual: "percent" },
    sample: { price: 4 * B, rent: 18 * M, annual: 25 },
    compute: ({ price, rent, annual }) => ({ headline: `رشد ${percent(Math.max(0, annual! - (rent! * 1200) / price!))} سربه‌سر`, caption: "رشد سالانه‌ای که خرید را هم‌ارز اجاره می‌کند", rows: [["اجاره یک سال", money(rent! * 12)], ["سود ازدست‌رفتهٔ پول", money((price! * annual!) / 100)], ["سود فرضی سپرده", percent(annual!)]], note: "مقایسهٔ ساده و بدون مالیات و تعمیرات.", say: "اگر فکر می‌کنی رشد قیمت کمتر از عدد سربه‌سر است، اجاره و سرمایه‌گذاری پول به‌صرفه‌تر است." }),
  }),
  rent_increase: calculator({
    group: "رهن، اجاره و سرمایه‌گذاری",
    title: "افزایش اجاره",
    description: "New deposit and rent after a percent increase.",
    example: "افزایش ۲۵ درصد رهن ۴۰۰ میلیون و اجاره ۱۰ میلیون",
    match: /افزایش (\d+|اجاره|رهن)|تمدید اجاره/,
    inputs: { deposit: /رهن|ودیعه/, rent: /اجاره/, raise: "percent" },
    sample: { deposit: 400 * M, rent: 10 * M, raise: 25 },
    compute: ({ deposit, rent, raise }) => ({ headline: money(rent! * (1 + raise! / 100)), caption: "اجاره جدید", rows: [["رهن جدید", money(deposit! * (1 + raise! / 100))], ["درصد افزایش", percent(raise!)]], say: "سقف قانونی افزایش اجاره ممکن است هر سال ابلاغ شود؛ قبل از توافق استعلام کن." }),
  }),
  future_price: calculator({
    group: "رهن، اجاره و سرمایه‌گذاری",
    title: "قیمت در آینده",
    description: "Price after some years at an assumed yearly growth.",
    example: "۵ میلیارد با رشد ۳۰ درصد ۳ سال بعد",
    match: /رشد .*سال|قیمت آینده/,
    inputs: { price: /./, growth: "percent", duration: "months" },
    sample: { price: 5 * B, growth: 30, duration: 36 },
    compute: ({ price, growth, duration }) => ({ headline: money(Math.round((price! * (1 + growth! / 100) ** (duration! / 12)) / M) * M), rows: [["امروز", money(price!)], ["رشد سالانه فرضی", percent(growth!)], ["مدت", months(duration!)]], say: "این فقط یک سناریو است، نه پیش‌بینی؛ با رشد کمتر هم حساب کن." }),
  }),
  cash_value: calculator({
    group: "رهن، اجاره و سرمایه‌گذاری",
    title: "اثر تورم روی پول",
    description: "Purchasing power of cash after some years of assumed inflation.",
    example: "تورم ۳۵ درصد با ۲ میلیارد تا ۲ سال",
    match: /تورم/,
    inputs: { amount: /./, inflation: "percent", duration: "months" },
    sample: { amount: 2 * B, inflation: 35, duration: 24 },
    compute: ({ amount, inflation, duration }) => ({ headline: money(Math.round(amount! / (1 + inflation! / 100) ** (duration! / 12) / M) * M), caption: "ارزش خرید به پول امروز", rows: [["مبلغ", money(amount!)], ["تورم فرضی", percent(inflation!)], ["مدت", months(duration!)]], say: "نگه داشتن پول نقد هم ریسک دارد؛ نقدشوندگی را هم در نظر بگیر." }),
  }),
  sale_profit: calculator({
    group: "رهن، اجاره و سرمایه‌گذاری",
    title: "سود فروش ملک",
    description: "Profit after assumed side costs on both sides.",
    example: "سود فروش با خرید ۳ میلیارد و فروش ۴ میلیارد",
    match: /سود فروش|چقدر سود کردم/,
    inputs: { bought: /خرید/, sold: /فروش/, costs: "percent" },
    sample: { bought: 3 * B, sold: 4 * B, costs: 1.8 },
    compute: ({ bought, sold, costs }) => {
      const side = ((bought! + sold!) * costs!) / 100;
      const profit = sold! - bought! - side;
      return { headline: money(profit), caption: "سود خالص", rows: [["هزینه‌های جانبی فرضی", money(side)], ["درصد سود", percent((profit * 100) / bought!)]], note: "مالیات لحاظ نشده است.", say: "این سود را با تورم همان مدت مقایسه کن." };
    },
  }),
  build_share: calculator({
    group: "رهن، اجاره و سرمایه‌گذاری",
    title: "مشارکت در ساخت",
    description: "Owner and builder shares from land value and construction cost.",
    example: "مشارکت در ساخت با زمین ۱۰ میلیارد و هزینه ساخت ۱۵ میلیارد",
    match: /مشارکت/,
    inputs: { land: /زمین/, build: /ساخت/ },
    sample: { land: 10 * B, build: 15 * B },
    compute: ({ land, build }) => {
      const owner = (land! * 100) / (land! + build!);
      return { headline: percent(owner), caption: "سهم تقریبی مالک", rows: [["سهم سازنده", percent(100 - owner)], ["ارزش زمین", money(land!)], ["هزینه ساخت", money(build!)]], note: "بدون سود و ریسک سازنده.", say: "سهم واقعی توافقی است؛ زمان‌بندی، مشخصات و ضمانت را در قرارداد بیاور." };
    },
  }),
};

// The listing check needs to know which area was named.
CALCULATOR_TOOLS.listing_check!.parse = ((base) => (input: string) => {
  const area = areaNamed(input);
  return { ...base(input), ...(area && { areaIndex: AREAS.indexOf(findArea(area.slug)!) + 1 }) };
})(CALCULATOR_TOOLS.listing_check!.parse!);
