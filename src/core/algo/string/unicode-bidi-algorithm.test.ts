/** Permutation and direction properties, known mixed-script cases, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./unicode-bidi-algorithm";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function visualOf(text: string): string {
    const frames = [...mod.run({ text })];
    checkFrames(frames, false);
    return String(frames[frames.length - 1]?.meta["visual"] ?? "");
}

function levelsOf(text: string): number[] {
    const frames = [...mod.run({ text })];
    return (frames[frames.length - 1]?.meta["levels"] ?? []) as number[];
}

describe("Unicode Bidirectional Algorithm", () => {
    it("is a permutation of the input", () => {
        for (const text of ["abc \u05D0\u05D1\u05D2 123", "\u05D0\u05D1 12 abc", "a, b. c", ""]) {
            expect([...visualOf(text)].sort()).toEqual([...text].sort());
        }
    });

    it("leaves pure left-to-right text alone", () => {
        for (const text of ["hello", "abc 123", "a, b. c", "  spaced  "]) {
            expect(visualOf(text)).toBe(text);
        }
    });

    it("reverses pure right-to-left runs", () => {
        expect(visualOf("\u05D0\u05D1\u05D2")).toBe("\u05D2\u05D1\u05D0");
        expect(visualOf("abc \u05D0\u05D1\u05D2")).toBe("abc \u05D2\u05D1\u05D0");
    });

    it("keeps digits in order while moving an RTL run", () => {
        expect(visualOf("\u05D0\u05D1\u05D2 123")).toBe("123 \u05D2\u05D1\u05D0");
    });

    it("keeps trailing whitespace at the paragraph level", () => {
        expect(visualOf("abc ")).toBe("abc ");
        expect(levelsOf("abc ")).toEqual([0, 0, 0, 0]);
    });

    it("keeps every level within two of the paragraph level", () => {
        for (const text of ["abc \u05D0\u05D1\u05D2 123", "\u05D0\u05D1 12 abc", "a1 \u05D0 2b"]) {
            for (const level of levelsOf(text)) {
                expect(level).toBeGreaterThanOrEqual(0);
                expect(level).toBeLessThanOrEqual(2);
            }
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        checkFrames(first, true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
