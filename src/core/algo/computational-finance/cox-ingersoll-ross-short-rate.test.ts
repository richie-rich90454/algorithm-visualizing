/**
 * cox-ingersoll-ross-short-rate.test.ts - Independent recurrence check from the
 * reported shocks, nonnegativity, summary statistics, Feller flag, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cox-ingersoll-ross-short-rate";

interface Task {
    kappa: number;
    theta: number;
    sigma: number;
    r0: number;
    dt: number;
    steps: number;
    seed: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        const path = frame.meta["path"] as number[];
        expect(frame.entities).toHaveLength(path.length);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Cox-Ingersoll-Ross Short Rate", () => {
    const input = mod.defaultInput as Task;

    it("reproduces every transition from the reported shocks", () => {
        const last = collect().at(-1)!;
        const path = last.meta["path"] as number[];
        const shocks = last.meta["shocks"] as number[];
        expect(path).toHaveLength(input.steps + 1);
        expect(shocks).toHaveLength(input.steps);
        for (let t = 0; t < input.steps; t += 1) {
            const rate = path[t] as number;
            const positive = Math.max(rate, 0);
            const expected = Math.max(
                0,
                rate + input.kappa * (input.theta - positive) * input.dt + input.sigma * Math.sqrt(positive) * Math.sqrt(input.dt) * (shocks[t] as number),
            );
            expect(Math.abs((path[t + 1] as number) - expected)).toBeLessThan(1e-5);
        }
    });

    it("keeps every rate nonnegative", () => {
        const path = collect().at(-1)!.meta["path"] as number[];
        for (const value of path) expect(value).toBeGreaterThanOrEqual(0);
    });

    it("reports consistent summary statistics and the Feller flag", () => {
        const last = collect().at(-1)!;
        const path = last.meta["path"] as number[];
        expect(last.meta["min"]).toBe(Math.min(...path));
        expect(last.meta["max"]).toBe(Math.max(...path));
        expect(Math.abs(Number(last.meta["mean"]) - path.reduce((sum, value) => sum + value, 0) / path.length)).toBeLessThan(1e-5);
        expect(last.meta["feller"]).toBe(2 * input.kappa * input.theta >= input.sigma * input.sigma);
    });

    it("changes the path when the seed changes", () => {
        const baseline = collect().at(-1)!.meta["path"];
        const other = collect({ ...input, seed: input.seed + 1 }).at(-1)!.meta["path"];
        expect(other).not.toEqual(baseline);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect());
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
