/** red-black-card-game-dp.test.ts - Value table against a direct recursive oracle. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./red-black-card-game-dp";

/** Direct backward-induction recursion from the definition of V. */
function brute(red: number, black: number): number {
    const memo = new Map<string, number>();
    const solve = (r: number, b: number): number => {
        if (r === 0 && b === 0) return 0;
        const key = `${r},${b}`;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        const total = r + b;
        const drawRed = r > 0 ? (r / total) * (1 + solve(r - 1, b)) : 0;
        const drawBlack = b > 0 ? (b / total) * (-1 + solve(r, b - 1)) : 0;
        const value = Math.max(0, drawRed + drawBlack);
        memo.set(key, value);
        return value;
    };
    return solve(red, black);
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[], red: number, black: number): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe((red + 1) * (black + 1));
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Red-black card game optimal stopping", () => {
    it("matches the direct recursion on many deck sizes", () => {
        const cases = [
            { red: 3, black: 2 },
            { red: 0, black: 4 },
            { red: 4, black: 0 },
            { red: 1, black: 1 },
            { red: 2, black: 5 },
            { red: 5, black: 5 },
        ];
        for (const input of cases) {
            const fs = frames(input);
            shapes(fs, input.red, input.black);
            expect(Math.abs(Number(fs[fs.length - 1]?.meta["answer"] ?? -1) - brute(input.red, input.black))).toBeLessThan(1e-9);
        }
    });

    it("satisfies the boundary values", () => {
        for (let r = 0; r <= 5; r += 1) {
            const fs = frames({ red: r, black: 0 });
            expect(fs[fs.length - 1]?.meta["answer"]).toBe(r);
        }
        for (let b = 0; b <= 5; b += 1) {
            const fs = frames({ red: 0, black: b });
            expect(fs[fs.length - 1]?.meta["answer"]).toBe(0);
        }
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
