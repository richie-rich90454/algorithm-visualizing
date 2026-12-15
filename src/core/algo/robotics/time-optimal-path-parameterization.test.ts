/**
 * time-optimal-path-parameterization.test.ts - Straight-line closed form,
 * feasibility inequalities, curvature limit, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./time-optimal-path-parameterization";

interface Input {
    path: Array<[number, number]>;
    vmax: number;
    amax: number;
    latmax: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], vertices: number): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(vertices);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Time-Optimal Path Parameterization", () => {
    it("matches the triangular closed form on a straight path", () => {
        const straight: Input = { path: [[0, 0], [50, 0], [100, 0]], vmax: 1000, amax: 100, latmax: 150 };
        const last = collect(straight).at(-1)!;
        expect(last.meta["totalTime"]).toBeCloseTo(2, 6);
        const speeds = last.meta["speeds"] as number[];
        expect(speeds[0]).toBe(0);
        expect(speeds[2]).toBe(0);
        expect(speeds[1]).toBeCloseTo(100, 6);
    });

    it("respects the limit and both acceleration inequalities", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        checkFrames(frames, input.path.length);
        const last = frames.at(-1)!;
        const speeds = last.meta["speeds"] as number[];
        const limits = last.meta["limits"] as number[];
        const ds = last.meta["ds"] as number[];
        expect(speeds[0]).toBe(0);
        expect(speeds[speeds.length - 1]).toBe(0);
        for (let i = 0; i < speeds.length; i += 1) {
            expect(speeds[i]!).toBeGreaterThanOrEqual(0);
            expect(speeds[i]!).toBeLessThanOrEqual(limits[i]! + 1e-6);
        }
        for (let i = 0; i + 1 < speeds.length; i += 1) {
            const budget = 2 * input.amax * ds[i]!;
            expect(speeds[i + 1]! ** 2 - speeds[i]! ** 2).toBeLessThanOrEqual(budget + 1e-6);
            expect(speeds[i]! ** 2 - speeds[i + 1]! ** 2).toBeLessThanOrEqual(budget + 1e-6);
        }
    });

    it("slows for a sharp corner because of the lateral limit", () => {
        const corner: Input = { path: [[0, 0], [50, 0], [50, 50]], vmax: 1000, amax: 100, latmax: 150 };
        const last = collect(corner).at(-1)!;
        const speeds = last.meta["speeds"] as number[];
        const limits = last.meta["limits"] as number[];
        expect(limits[1]!).toBeLessThan(100);
        expect(speeds[1]!).toBeLessThanOrEqual(limits[1]! + 1e-6);
        expect(speeds[1]!).toBeCloseTo(limits[1]!, 6);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as Input;
        const lines = checkFrames(collect(), input.path.length);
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
