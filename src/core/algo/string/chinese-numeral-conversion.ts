/**
 * chinese-numeral-conversion.ts - Chinese numerals to integers.
 *
 * Chinese numerals are written with digit characters and place-value units.
 * Small units (十, 百, 千) scale the digit in front of them inside a section;
 * large units (万, 亿, 兆) fold the finished section into the running total.
 * The parser also accepts the financial forms (壹, 贰, 拾, 佰, 仟, 萬, 億) and
 * the alternate character 两 for two.
 *
 *   Time:  O(n) for n characters
 *   Space: O(n) for the recorded steps
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const DIGITS = new Map<string, number>([
    ["零", 0], ["〇", 0],
    ["一", 1], ["壹", 1], ["幺", 1],
    ["二", 2], ["贰", 2], ["貳", 2], ["两", 2], ["兩", 2],
    ["三", 3], ["叁", 3], ["參", 3],
    ["四", 4], ["肆", 4],
    ["五", 5], ["伍", 5],
    ["六", 6], ["陆", 6], ["陸", 6],
    ["七", 7], ["柒", 7],
    ["八", 8], ["捌", 8],
    ["九", 9], ["玖", 9],
]);

const SMALL_UNITS = new Map<string, number>([
    ["十", 10], ["拾", 10],
    ["百", 100], ["佰", 100],
    ["千", 1000], ["仟", 1000],
]);

const BIG_UNITS = new Map<string, number>([
    ["万", 1e4], ["萬", 1e4],
    ["亿", 1e8], ["億", 1e8],
    ["兆", 1e12],
]);

interface Step {
    index: number;
    char: string;
    line: number;
    note: string;
    total: number;
    section: number;
    digit: number;
    state: EntityState;
}

interface Parsed {
    value: number;
    steps: Step[];
    ignored: string[];
}

function parse(text: string): Parsed {
    let total = 0;
    let section = 0;
    let digit = 0;
    let sign = 1;
    const steps: Step[] = [];
    const ignored: string[] = [];

    for (let index = 0; index < text.length; index += 1) {
        const char = text[index] ?? "";

        if (char === "负" || char === "負") {
            sign = -1;
            steps.push({ index, char, line: 5, note: "a leading 负 makes the value negative", total, section, digit, state: "highlight" });
            continue;
        }

        const d = DIGITS.get(char);
        if (d !== undefined) {
            digit = d;
            steps.push({ index, char, line: 1, note: `digit ${char} is worth ${d}`, total, section, digit, state: "active" });
            continue;
        }

        const small = SMALL_UNITS.get(char);
        if (small !== undefined) {
            const scale = digit === 0 ? 1 : digit;
            section += scale * small;
            digit = 0;
            steps.push({ index, char, line: 2, note: `${char} adds ${scale} times ${small} to the section`, total, section, digit, state: "comparing" });
            continue;
        }

        const big = BIG_UNITS.get(char);
        if (big !== undefined) {
            section += digit;
            digit = 0;
            if (section === 0) {
                total *= big;
            } else {
                total += section * big;
            }
            section = 0;
            steps.push({ index, char, line: 3, note: `${char} folds the section into the total at scale ${big}`, total, section, digit, state: "pivot" });
            continue;
        }

        if (!/\s/.test(char)) ignored.push(char);
    }

    total += section + digit;
    return { value: sign * total, steps, ignored };
}

function makeText(text: string, index: number, steps: Step[]): VisualEntity[] {
    const states = new Map<number, EntityState>();
    for (const step of steps) states.set(step.index, step.state);
    return makeCharacters(text).map((entity) => {
        const i = Number(entity.metadata["index"]);
        const state = i === index ? "active" : states.get(i) ?? "idle";
        return { ...entity, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { numeral?: string } | null) ?? {};
    const text = typeof task.numeral === "string" && task.numeral.length > 0 ? task.numeral : "三千零二十万零五";
    const parsed = parse(text);
    let step = 0;

    const frame = (entities: VisualEntity[], description: string, line: number, extra: Record<string, number | string | boolean> = {}): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { value: parsed.value, total: 0, section: 0, digit: 0, ...extra },
    });

    yield frame(makeText(text, -1, []), `Chinese numeral "${text}" starts at total 0, section 0, digit 0.`, 0);
    step += 1;

    for (const s of parsed.steps) {
        yield frame(
            makeText(text, s.index, parsed.steps),
            `${s.note} (total ${s.total}, section ${s.section}, digit ${s.digit}).`,
            s.line,
            { total: s.total, section: s.section, digit: s.digit },
        );
        step += 1;
    }

    yield frame(
        makeText(text, -1, parsed.steps),
        parsed.ignored.length === 0
            ? "Every character was a numeral, so nothing had to be skipped."
            : `Skipped non-numeral characters: ${parsed.ignored.join(" ")}.`,
        4,
        { ignored: parsed.ignored.join(""), valid: parsed.ignored.length === 0 },
    );
    step += 1;

    yield frame(
        makeText(text, -1, parsed.steps),
        `Flushed the last section and digit and applied the sign, giving ${parsed.value}.`,
        5,
        { value: parsed.value },
    );
    step += 1;

    yield frame(
        makeText(text, -1, parsed.steps),
        `Done: "${text}" is ${parsed.value}.`,
        6,
        { value: parsed.value, steps: parsed.steps.length },
    );
}

const module: AlgorithmModule = {
    id: "chinese-numeral-conversion",
    name: "Chinese Numeral Conversion",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { numeral: "三千零二十万零五" },
    visualType: "text",
    run,
    pseudocode: [
        "start with total = 0, section = 0, digit = 0, and sign = 1",
        "scan each character; on a digit remember its value",
        "on 十, 百, or 千 add (digit or 1) times the unit to the section",
        "on 万, 亿, or 兆 fold the section into the total at that scale",
        "skip spaces, punctuation, and unknown characters",
        "flush the last section and digit, then apply the sign",
        "report the integer value",
    ],
    education: {
        intuition:
            "A Chinese numeral is a place-value expression written with words instead of columns. Digits accumulate into a small section, units such as 百 multiply that section, and large units such as 万 push the finished section into the running total. Reading left to right and folding at each large unit reproduces the number without needing the digits to be aligned in columns.",
        invariants: [
            "total plus section plus digit always equals the value of the prefix read so far.",
            "digit is always in the range 0 through 9 and is reset after every unit.",
            "A small unit with no digit in front of it contributes exactly one unit, which is why 十 alone means ten.",
        ],
        correctness:
            "Each rule updates the same running value: a digit replaces the pending digit, a small unit adds the pending digit times its place value, and a large unit multiplies the completed section by its scale before adding it to the total. Because the updates preserve the prefix value, the final flush of section and digit yields the value of the whole string. The only special case is 万亿, where an empty section means the earlier total itself is being scaled, so the total is multiplied instead of added.",
        complexityRationale:
            "The parser visits each character once and does constant work per character, so the time is linear in the length of the numeral. It records one step per numeral character and keeps a few counters, giving linear space in the input length.",
        uses: [
            "Reading dates, prices, and legal amounts written in Chinese",
            "Digitizing historical documents and inscriptions",
            "Locale-aware number parsing in text processing pipelines",
        ],
        references: [
            "Needham, J. Science and Civilisation in China, Vol. 3, Cambridge University Press",
            "Unicode Consortium, The Unicode Standard, Chapter 15, numerals",
            "Kane, D. The Chinese Language: Its History and Current Usage, Tuttle, 2006",
        ],
        workedExample:
            "For 三千零二十万零五: 三 and 千 give section 3000; 零 leaves digit 0; 二 and 十 give section 3020; 万 folds it to total 30200000; 零 and 五 leave digit 5; the final flush adds 5, so the value is 30200005. The financial form 壹佰贰拾叁 parses to 123 by the same rules.",
    },
};

export default module;
