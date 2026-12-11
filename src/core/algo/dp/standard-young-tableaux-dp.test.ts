/** standard-young-tableaux-dp.test.ts - Young-lattice DP against the hook-length formula. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./standard-young-tableaux-dp";

/** Independent count via the hook-length formula n! / product of hooks. */
function hooks(shape: number[]): number {
    const n = shape.reduce((sum, row) => sum + row, 0);
    let factorial = 1;
    for (let i = 2; i <= n; i += 1) factorial *= i;
    let product = 1;
    shape.forEach((row, r) => {
        for (let c = 0; c < row; c += 1) {
            const right = row - c - 1;
            const below = shape.slice(r + 1).filter((length) => length > c).length;
            product *= right + below + 1;
        }
    });
    return factorial / product;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[], cellCount: number): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe(cellCount);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Standard Young tableaux DP", () => {
    it("matches the hook-length formula", () => {
        const cases = [[4, 3, 2, 1], [2, 1], [3, 2, 1], [5], [1, 1, 1], [3, 3], [4, 2]];
        for (const shape of cases) {
            const fs = frames({ shape });
            shapes(fs, shape.reduce((sum, row) => sum + row, 0));
            expect(fs[fs.length - 1]?.meta["answer"]).toBe(hooks(shape));
        }
    });

    it("counts the staircase shape as 768", () => {
        const fs = frames(mod.defaultInput);
        expect(fs[fs.length - 1]?.meta["answer"]).toBe(768);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) { /* drain */ }
        expect(g.next().done).toBe(true);
    });
});
