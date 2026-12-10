/** guillotine-cutting-2d.test.ts - Table against a brute-force cut recursion. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./guillotine-cutting-2d";

interface Piece { w: number; h: number; value: number }
type Input = { width: number; height: number; pieces: Piece[] };

/** Independent recursive search over every guillotine cut (memoized by size). */
function brute(input: Input): number {
    const { width, height, pieces } = input;
    const memo = new Map<string, number>();
    const valueOf = (w: number, h: number): number =>
        pieces.reduce((acc, p) => (p.w === w && p.h === h ? Math.max(acc, p.value) : acc), 0);
    const solve = (w: number, h: number): number => {
        if (w <= 0 || h <= 0) return 0;
        const key = `${w},${h}`;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        let best = valueOf(w, h);
        for (let x = 1; x < w; x += 1) best = Math.max(best, solve(x, h) + solve(w - x, h));
        for (let y = 1; y < h; y += 1) best = Math.max(best, solve(w, y) + solve(w, h - y));
        memo.set(key, best);
        return best;
    };
    return solve(width, height);
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Guillotine cutting 2D", () => {
    it("matches the brute-force cut recursion", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { width: 3, height: 3, pieces: [{ w: 2, h: 2, value: 5 }, { w: 1, h: 1, value: 1 }] },
            { width: 5, height: 2, pieces: [{ w: 2, h: 1, value: 3 }, { w: 5, h: 2, value: 9 }] },
            { width: 2, height: 2, pieces: [{ w: 1, h: 2, value: 4 }] },
        ];
        for (const input of cases) {
            const fs = frames(input);
            shapes(fs);
            expect(fs[fs.length - 1]?.meta["answer"]).toBe(brute(input));
        }
    });

    it("is monotone in both dimensions and at least any fitting piece", () => {
        const input = mod.defaultInput as Input;
        const best = new Map<string, number>();
        for (const f of frames(input)) {
            const w = Number(f.meta["w"] ?? 0);
            const h = Number(f.meta["h"] ?? 0);
            const value = Number(f.meta["value"] ?? 0);
            if (w > 0 && h > 0) best.set(`${w},${h}`, value);
        }
        for (let w = 1; w <= input.width; w += 1) {
            for (let h = 1; h <= input.height; h += 1) {
                const here = best.get(`${w},${h}`) ?? 0;
                if (w > 1) expect(here).toBeGreaterThanOrEqual(best.get(`${w - 1},${h}`) ?? 0);
                if (h > 1) expect(here).toBeGreaterThanOrEqual(best.get(`${w},${h - 1}`) ?? 0);
            }
        }
        for (const p of input.pieces) {
            if (p.w <= input.width && p.h <= input.height) {
                expect(best.get(`${input.width},${input.height}`) ?? 0).toBeGreaterThanOrEqual(p.value);
            }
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
