/** unit-selection-dp.test.ts - Correctness against exhaustive enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./unit-selection-dp";

interface Candidate {
    target: number;
    join: number[];
}

interface Input {
    layers: Candidate[][];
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
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        expect(f.meta).toBeDefined();
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

/** Enumerate every unit combination and keep the cheapest total cost. */
function brute(layers: Candidate[][]): number {
    let best = Number.POSITIVE_INFINITY;
    const walk = (position: number, previous: number, cost: number): void => {
        if (position === layers.length) {
            best = Math.min(best, cost);
            return;
        }
        const layer = layers[position] ?? [];
        for (let j = 0; j < layer.length; j += 1) {
            const candidate = layer[j] as Candidate;
            const join = position === 0 ? 0 : candidate.join[previous] ?? 0;
            walk(position + 1, j, cost + candidate.target + join);
        }
    };
    walk(0, -1, 0);
    return best;
}

describe("Unit Selection DP", () => {
    const input = mod.defaultInput as Input;

    it("finds the cheapest unit sequence over the default input", () => {
        const fs = frames(input);
        shapes(fs);
        const final = fs[fs.length - 1];
        expect(final?.meta["bestCost"]).toBe(brute(input.layers));
        const path = final?.meta["path"] as number[];
        let total = 0;
        for (let i = 0; i < input.layers.length; i += 1) {
            const candidate = (input.layers[i] ?? [])[path[i] ?? 0] as Candidate;
            total += candidate.target;
            if (i > 0) total += candidate.join[path[i - 1] ?? 0] ?? 0;
        }
        expect(total).toBe(brute(input.layers));
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        const a = JSON.stringify(frames(input));
        const b = JSON.stringify(frames(input));
        expect(a).toBe(b);
    });
});
