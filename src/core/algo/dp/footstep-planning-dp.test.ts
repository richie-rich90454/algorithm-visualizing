/** footstep-planning-dp.test.ts - Correctness against exhaustive foothold sequences. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./footstep-planning-dp";

interface Input {
    layers: number[][];
    reach: number;
    stepPenalty: number;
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

function walkCost(input: Input, path: number[]): number {
    if (path.length !== input.layers.length) return Number.POSITIVE_INFINITY;
    let total = 0;
    for (let i = 0; i < path.length; i += 1) {
        const j = path[i] ?? 0;
        const layer = input.layers[i] ?? [];
        if (j < 0 || j >= layer.length) return Number.POSITIVE_INFINITY;
        total += layer[j] ?? 0;
        if (i > 0) {
            const delta = Math.abs(j - (path[i - 1] ?? 0));
            if (delta > input.reach) return Number.POSITIVE_INFINITY;
            total += input.stepPenalty * delta;
        }
    }
    return total;
}

/** Independent oracle: try every foothold sequence. */
function brute(input: Input): number {
    let best = Number.POSITIVE_INFINITY;
    const visit = (i: number, path: number[]): void => {
        if (i === input.layers.length) {
            best = Math.min(best, walkCost(input, path));
            return;
        }
        for (let j = 0; j < (input.layers[i]?.length ?? 0); j += 1) {
            path.push(j);
            visit(i + 1, path);
            path.pop();
        }
    };
    visit(0, []);
    return best;
}

describe("Footstep Planning DP", () => {
    const input = mod.defaultInput as Input;

    it("matches exhaustive foothold enumeration", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(input), 9);
    });

    it("returns a feasible path whose cost equals the answer", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        const path = final?.meta["path"] as number[];
        expect(path.length).toBe(input.layers.length);
        expect(walkCost(input, path)).toBeCloseTo(Number(final?.meta["answer"]), 9);
    });

    it("handles a single layer", () => {
        const one: Input = { layers: [[4, 1, 7]], reach: 1, stepPenalty: 2 };
        const fs = frames(one);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(1, 9);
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
