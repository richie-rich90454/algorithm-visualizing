/**
 * path-relinking.test.ts – Oracle, shape, termination and determinism checks
 * for Path Relinking.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./path-relinking";

const CITIES: Array<[number, number]> = [
    [0, 0],
    [4, 1],
    [7, 4],
    [5, 8],
    [1, 7],
    [-3, 4],
    [-1, 1],
    [3, 4],
];

function tourCost(tour: number[]): number {
    let total = 0;
    for (let index = 0; index < tour.length; index += 1) {
        const [ax, ay] = CITIES[tour[index] as number] as [number, number];
        const [bx, by] = CITIES[tour[(index + 1) % tour.length] as number] as [number, number];
        total += Math.hypot(ax - bx, ay - by);
    }
    return total;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function order(frame: VisualFrame): number[] {
    return frame.entities.map((entity) => entity.value as number);
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Path Relinking", () => {
    const start = [0, 1, 2, 3, 4, 5, 6, 7];
    const target = [0, 2, 4, 6, 1, 3, 5, 7];

    it("emits well-formed frames and terminates", () => {
        checkShape(collect({ start, target }));
    });

    it("reaches the target and never revisits a matched position", () => {
        const frames = collect({ start, target });
        const distances = frames
            .filter((frame) => frame.codeLineNumber === 1)
            .map((frame) => frame.meta["distance"] as number);
        expect(distances.length).toBeGreaterThan(0);
        expect(distances[distances.length - 1]).toBeGreaterThanOrEqual(1);
        for (let index = 1; index < distances.length; index += 1) {
            expect(distances[index]).toBeLessThan(distances[index - 1] as number);
        }
        const reached = frames.some((frame) => order(frame).join(",") === target.join(","));
        expect(reached).toBe(true);
        expect(Math.min(...frames.map((frame) => frame.meta["distance"] as number))).toBe(0);
    });

    it("returns a best tour no worse than either endpoint", () => {
        const last = collect({ start, target }).at(-1);
        const best = last?.meta["bestCost"] as number;
        expect(best).toBeLessThanOrEqual(Math.min(tourCost(start), tourCost(target)) + 1e-9);
    });

    it("keeps every frame a permutation of the cities", () => {
        for (const frame of collect({ start, target })) {
            expect([...order(frame)].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ start, target }))).toBe(
            JSON.stringify(collect({ start, target })),
        );
    });
});
