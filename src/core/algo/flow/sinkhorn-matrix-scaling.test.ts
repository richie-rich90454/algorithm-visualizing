/**
 * sinkhorn-matrix-scaling.test.ts - Marginal feasibility, exact 2x2 transport
 * oracle, frame shape, line coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sinkhorn-matrix-scaling";

type Input = {
    cost: number[][];
    row: number[];
    col: number[];
    epsilon: number;
    maxIterations?: number;
};

const parsePlan = (meta: Record<string, unknown> | undefined, n: number): number[][] => {
    const flat = String(meta?.["plan"] ?? "")
        .split(" ")
        .filter(Boolean)
        .map(Number);
    return Array.from({ length: n }, (_, i) => flat.slice(i * n, (i + 1) * n));
};

/** Exact optimal transport for 2x2: the plan has one free parameter, so the
 *  linear cost is minimized at an endpoint of its feasible interval. */
function exact2x2(cost: number[][], row: number[], col: number[]): number {
    const r0 = row[0] as number;
    const c0 = col[0] as number;
    const c1 = col[1] as number;
    const lo = Math.max(0, r0 - c1);
    const hi = Math.min(r0, c0);
    const value = (x: number): number =>
        x * (cost[0]?.[0] ?? 0) +
        (r0 - x) * (cost[0]?.[1] ?? 0) +
        (c0 - x) * (cost[1]?.[0] ?? 0) +
        (c1 - (r0 - x)) * (cost[1]?.[1] ?? 0);
    return Math.min(value(lo), value(hi));
}

const checkFrames = (frames: VisualFrame[], n: number): void => {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length).toBe(n * n + 2 * n);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const rows = new Set(frame.entities.map((e) => e.metadata["row"]));
        expect(rows.size).toBe(n + 2);
    });
};

describe("Sinkhorn Matrix Scaling", () => {
    it("produces a plan with the requested marginals", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.cost.length);
        const plan = parsePlan(frames.at(-1)?.meta, input.cost.length);
        plan.forEach((line, i) => {
            expect(line.reduce((s, x) => s + x, 0)).toBeCloseTo(input.row[i] as number, 4);
        });
        for (let j = 0; j < input.cost.length; j += 1) {
            expect(plan.reduce((s, line) => s + (line[j] ?? 0), 0)).toBeCloseTo(input.col[j] as number, 4);
        }
    });

    it("approaches the exact 2x2 transport cost as epsilon shrinks", () => {
        const cost = [
            [0, 1],
            [1, 0],
        ];
        const row = [0.5, 0.5];
        const col = [0.5, 0.5];
        const optimum = exact2x2(cost, row, col);
        const costAt = (epsilon: number): number => {
            const frames = [...mod.run({ cost, row, col, epsilon, maxIterations: 150 })];
            return frames.at(-1)?.meta["transportCost"] as number;
        };
        const coarse = costAt(0.4);
        const fine = costAt(0.02);
        expect(coarse).toBeGreaterThanOrEqual(optimum - 1e-9);
        expect(fine).toBeGreaterThanOrEqual(optimum - 1e-9);
        expect(fine).toBeLessThanOrEqual(coarse + 1e-9);
        expect(Math.abs(fine - optimum)).toBeLessThan(0.02);
    });

    it("does not exceed the marginal targets in the default plan", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const plan = parsePlan(frames.at(-1)?.meta, input.cost.length);
        plan.forEach((line, i) => {
            expect(line.reduce((s, x) => s + x, 0)).toBeLessThanOrEqual((input.row[i] as number) + 1e-4);
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates cleanly and reports convergence", () => {
        const generator = mod.run(mod.defaultInput);
        const frames = [...generator];
        expect(frames.length).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(frames.at(-1)?.meta["error"]).toBeLessThan(1e-6);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
