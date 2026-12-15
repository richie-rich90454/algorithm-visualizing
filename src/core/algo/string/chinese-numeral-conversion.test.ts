/** Chinese numeral conversion: known vectors, an independent stack parser, and frame shape. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./chinese-numeral-conversion";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

const DIGITS: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 壹: 1, 二: 2, 贰: 2, 两: 2, 三: 3, 叁: 3, 四: 4, 肆: 4, 五: 5, 伍: 5, 六: 6, 陆: 6, 七: 7, 柒: 7, 八: 8, 捌: 8, 九: 9, 玖: 9 };
const SMALL: Record<string, number> = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000 };
const BIG: Record<string, number> = { 万: 1e4, 萬: 1e4, 亿: 1e8, 億: 1e8, 兆: 1e12 };

// Independent oracle: push scaled sections onto a stack and sum at the end.
function reference(text: string): number {
    let sign = 1;
    let pending = 0;
    let section = 0;
    let stack: number[] = [];
    for (const ch of text) {
        if (ch === "负" || ch === "負") sign = -1;
        else if (ch in DIGITS) pending = DIGITS[ch] ?? 0;
        else if (ch in SMALL) { section += (pending === 0 ? 1 : pending) * (SMALL[ch] ?? 1); pending = 0; }
        else if (ch in BIG) {
            section += pending;
            pending = 0;
            const scale = BIG[ch] ?? 1;
            if (section === 0) stack = [(stack.reduce((a, b) => a + b, 0)) * scale];
            else stack.push(section * scale);
            section = 0;
        }
    }
    return sign * (stack.reduce((a, b) => a + b, 0) + section + pending);
}

function value(frames: VisualFrame[]): number {
    return Number(frames[frames.length - 1]?.meta["value"]);
}

describe("Chinese Numeral Conversion", () => {
    it("matches published-style known values", () => {
        const known: Array<[string, number]> = [
            ["一", 1], ["十", 10], ["十一", 11], ["二十", 20], ["一百零一", 101],
            ["一千零一十", 1010], ["两千", 2000], ["一万", 10000], ["一亿", 100000000],
            ["十亿", 1000000000], ["一万亿", 1000000000000], ["三千零二十万零五", 30200005],
            ["壹佰贰拾叁", 123], ["负五", -5], ["〇", 0],
        ];
        for (const [text, expected] of known) expect(value([...mod.run({ numeral: text })])).toBe(expected);
    });

    it("agrees with an independent stack-based parser", () => {
        const inputs = ["七", "九十九", "三百八十", "五千零六", "十二万三千四百五十六", "二亿零三百万", "负一百", "零", "两百零二"];
        for (const numeral of inputs) {
            const frames = [...mod.run({ numeral })];
            checkFrames(frames);
            expect(value(frames)).toBe(reference(numeral));
        }
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
