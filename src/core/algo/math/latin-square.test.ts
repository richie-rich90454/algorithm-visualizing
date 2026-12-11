/** Known enumeration counts, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./latin-square";
import type { VisualFrame } from "@/types";

/** Number of Latin squares of order n (OEIS A002860). */
const KNOWN: Record<number, number> = { 1: 1, 2: 2, 3: 12, 4: 576 };

function finalMeta(n: number): VisualFrame["meta"] {
    const frames = [...mod.run({ n })];
    return frames[frames.length - 1]?.meta ?? {};
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Latin Square Enumeration", () => {
    for (const n of [1, 2, 3]) {
        it(`counts the ${KNOWN[n]} Latin squares of order ${n}`, () => {
            expect(finalMeta(n)["total"]).toBe(KNOWN[n]);
        });
    }

    it("counts the 576 Latin squares of order 4", () => {
        expect(finalMeta(4)["total"]).toBe(KNOWN[4]);
    });

    it("every counted grid satisfies the row and column property", () => {
        const frames = [...mod.run({ n: 3 })];
        let checked = 0;
        for (const frame of frames) {
            if (frame.codeLineNumber !== 4) continue;
            const grid = frame.meta["grid"] as number[][];
            const rowsOk = grid.every((row) => new Set(row).size === 3);
            const colsOk = [0, 1, 2].every(
                (col) => new Set(grid.map((row) => row[col])).size === 3,
            );
            expect(rowsOk && colsOk).toBe(true);
            checked += 1;
        }
        expect(checked).toBe(12);
    });

    it("keeps frames well shaped", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
