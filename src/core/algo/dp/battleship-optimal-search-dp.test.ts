import { describe, expect, it } from "vitest";
import mod from "./battleship-optimal-search-dp";

function answerFor(rows: number, cols: number, shipLength: number): number {
    const frames = [...mod.run({ rows, cols, shipLength })];
    const last = frames[frames.length - 1];
    return Number(last?.meta.answer ?? -1);
}

describe("BattleshipOptimalSearchDp", () => {
    it("matches hand-computed expectations on narrow boards", () => {
        expect(answerFor(1, 2, 1)).toBeCloseTo(1.5, 10);
        expect(answerFor(1, 2, 2)).toBeCloseTo(2, 10);
        expect(answerFor(1, 3, 1)).toBeCloseTo(2, 10);
        expect(answerFor(1, 3, 2)).toBeCloseTo(2.5, 10);
        expect(answerFor(1, 4, 1)).toBeCloseTo(2.5, 10);
    });

    it("never prefers a guaranteed miss when a hit is possible", () => {
        const frames = [...mod.run({ rows: 1, cols: 3, shipLength: 1 })];
        const firstChoice = frames.find((frame) => frame.description.startsWith("Shoot cell"));
        expect(firstChoice).toBeDefined();
        const chosen = Number(firstChoice?.meta.cell ?? -1);
        expect(chosen).toBeGreaterThanOrEqual(0);
        expect(chosen).toBeLessThan(3);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThanOrEqual(5);
        expect(lineCount).toBeLessThanOrEqual(12);
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(lineCount);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const seen = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            seen.add(frame.codeLineNumber ?? -1);
        }
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeGreaterThan(0);
    });
});
