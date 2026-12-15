/**
 * position-based-dynamics.test.ts - Independent projection formula, residual
 * convergence, pinned-particle invariant, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./position-based-dynamics";

interface Input {
    points: Array<[number, number]>;
    pinned: number[];
    constraints: Array<[number, number]>;
    iterations: number;
    steps: number;
    gravity: number;
    dt: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], input: Input): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities).toHaveLength(input.points.length);
        expect(frame.edges).toHaveLength(input.constraints.length);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.entities.every((entity) => Number.isFinite(entity.x) && Number.isFinite(entity.y))).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Position-Based Dynamics", () => {
    const input = mod.defaultInput as Input;

    it("reports each projection with the exact length-error formula", () => {
        const frames = collect();
        const rest = frames[0]!.meta["restLengths"] as number[];
        let checked = 0;
        for (const frame of frames) {
            const k = frame.meta["constraint"];
            if (typeof k !== "number") continue;
            const distance = frame.meta["distance"] as number;
            const correction = frame.meta["correction"] as number;
            expect(correction).toBeCloseTo((distance - (rest[k] as number)) / distance, 5);
            checked += 1;
        }
        expect(checked).toBeGreaterThan(4);
    });

    it("converges the constraint lengths under load", () => {
        const loaded: Input = {
            points: [
                [100, 50],
                [160, 50],
                [220, 50],
                [280, 50],
            ],
            pinned: [0],
            constraints: [
                [0, 1],
                [1, 2],
                [2, 3],
            ],
            iterations: 12,
            steps: 3,
            gravity: 300,
            dt: 0.02,
        };
        const frames = collect(loaded);
        checkFrames(frames, loaded);
        const last = frames.at(-1)!;
        const lengths = last.meta["lengths"] as number[];
        const rest = last.meta["restLengths"] as number[];
        lengths.forEach((value, k) => expect(Math.abs(value - (rest[k] as number))).toBeLessThan(0.5));
    });

    it("never moves a pinned particle", () => {
        const start = input.points[0] as [number, number];
        for (const frame of collect()) {
            const pinned = frame.entities.find((entity) => entity.metadata["pinned"] === true);
            expect(pinned).toBeDefined();
            expect(pinned!.x).toBe(start[0]);
            expect(pinned!.y).toBe(start[1]);
        }
    });

    it("leaves an already consistent free configuration untouched", () => {
        const free: Input = {
            points: [
                [0, 0],
                [50, 0],
                [100, 0],
            ],
            pinned: [],
            constraints: [
                [0, 1],
                [1, 2],
            ],
            iterations: 4,
            steps: 2,
            gravity: 0,
            dt: 0.02,
        };
        const last = collect(free).at(-1)!;
        expect(last.meta["lengths"]).toEqual(last.meta["restLengths"]);
        expect(last.meta["positionSum"]).toEqual({ x: 150, y: 0 });
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input);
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
