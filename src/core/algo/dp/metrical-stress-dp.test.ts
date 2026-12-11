/** metrical-stress-dp.test.ts - Correctness against every foot parse. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./metrical-stress-dp";

interface Input {
    weights: number[];
    footPenalty: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

/** Enumerate every composition into feet of size one or two. */
function brute(weights: number[], penalty: number): number {
    let best = Number.NEGATIVE_INFINITY;
    const walk = (position: number, score: number): void => {
        if (position === weights.length) {
            best = Math.max(best, score);
            return;
        }
        const single = (weights[position] ?? 0) - penalty;
        walk(position + 1, score + single);
        if (position + 1 < weights.length) {
            const pair = Math.max(weights[position] ?? 0, weights[position + 1] ?? 0) - penalty;
            walk(position + 2, score + pair);
        }
    };
    walk(0, 0);
    return best;
}

describe("Metrical Stress DP", () => {
    const input = mod.defaultInput as Input;

    it("matches the exhaustive best foot parse", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["score"]).toBe(brute(input.weights, input.footPenalty));
    });

    it("returns feet that cover the word and score the optimum", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        const feet = final?.meta["feet"] as number[];
        expect(feet.reduce((a, b) => a + b, 0)).toBe(input.weights.length);
        expect(feet.every((size) => size === 1 || size === 2)).toBe(true);
        let position = 0;
        let score = 0;
        for (const size of feet) {
            const stressed = size === 1
                ? input.weights[position] ?? 0
                : Math.max(input.weights[position] ?? 0, input.weights[position + 1] ?? 0);
            score += stressed - input.footPenalty;
            position += size;
        }
        expect(score).toBe(final?.meta["score"]);
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
