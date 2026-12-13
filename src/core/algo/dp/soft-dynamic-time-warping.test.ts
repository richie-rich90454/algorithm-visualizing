/** soft-dynamic-time-warping.test.ts - Checks against explicit path enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./soft-dynamic-time-warping";

/** Sum of squared differences along every monotone alignment path. */
function pathCosts(a: number[], b: number[]): number[] {
    const costs: number[] = [];
    const walk = (i: number, j: number, total: number): void => {
        const cell = ((a[i - 1] ?? 0) - (b[j - 1] ?? 0)) ** 2;
        const next = total + cell;
        if (i === a.length && j === b.length) {
            costs.push(next);
            return;
        }
        if (i < a.length) walk(i + 1, j, next);
        if (j < b.length) walk(i, j + 1, next);
        if (i < a.length && j < b.length) walk(i + 1, j + 1, next);
    };
    walk(1, 1, 0);
    return costs;
}

/** Independent soft minimum over the enumerated path costs. */
function softDtwOracle(a: number[], b: number[], gamma: number): number {
    const costs = pathCosts(a, b);
    const best = Math.min(...costs);
    let sum = 0;
    for (const cost of costs) sum += Math.exp(-(cost - best) / gamma);
    return best - gamma * Math.log(sum);
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Soft Dynamic Time Warping", () => {
    it("matches explicit enumeration of all alignment paths", () => {
        const cases: Array<[number[], number[]]> = [
            [[1, 3, 4, 2], [1, 2, 4, 3]],
            [[0, 1, 2], [0, 2]],
            [[2, -1, 5, 3], [1, 4, 0, 2]],
            [[1, 1, 1], [2, 2]],
        ];
        for (const [a, b] of cases) {
            for (const gamma of [0.25, 0.5, 1]) {
                const fs = frames({ seriesA: a, seriesB: b, gamma });
                shapes(fs);
                const cost = fs[fs.length - 1]?.meta["cost"];
                expect(cost).toBeCloseTo(softDtwOracle(a, b, gamma), 6);
            }
        }
    });

    it("covers every pseudocode line on the default input", () => {
        const fs = frames(mod.defaultInput);
        const seen = new Set(fs.map((f) => f.codeLineNumber ?? 0));
        const pc = mod.pseudocode ?? [];
        for (let line = 0; line < pc.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
