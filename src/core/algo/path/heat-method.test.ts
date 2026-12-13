/**
 * heat-method.test.ts – BFS oracle, path validity, shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import heatMethod from "./heat-method";

interface HeatInput {
    width: number;
    height: number;
    start: [number, number];
    target: [number, number];
}

const input = heatMethod.defaultInput as HeatInput;

const bfsDistance = (): number => {
    const startKey = `${input.start[0]},${input.start[1]}`;
    const targetKey = `${input.target[0]},${input.target[1]}`;
    const distance = new Map<string, number>([[startKey, 0]]);
    const queue = [startKey];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        if (current === targetKey) {
            return distance.get(current) ?? 0;
        }
        const [x, y] = current.split(",").map(Number);
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const nx = (x ?? 0) + (dx ?? 0);
            const ny = (y ?? 0) + (dy ?? 0);
            const key = `${nx},${ny}`;
            if (
                nx < 0 ||
                ny < 0 ||
                nx >= input.width ||
                ny >= input.height ||
                distance.has(key)
            ) {
                continue;
            }
            distance.set(key, (distance.get(current) ?? 0) + 1);
            queue.push(key);
        }
    }
    return Infinity;
};

const collect = () => [...heatMethod.run(heatMethod.defaultInput)];

describe("HeatMethod", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(3);
        const lineCount = heatMethod.pseudocode?.length ?? 0;
        frames.forEach((frame, step) => {
            expect(frame.stepNumber).toBe(step);
            expect(frame.entities.length).toBe(input.width * input.height);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("grid");
        });
    });

    it("approximates the BFS distance and traces an adjacent path", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const targetDistance = last?.meta.distanceTarget as number;
        const startDistance = last?.meta.distanceStart as number;
        expect(startDistance).toBeCloseTo(0, 5);
        expect(Math.abs(targetDistance - bfsDistance())).toBeLessThanOrEqual(3);

        const path = last?.meta.path as number[];
        const startIndex = input.start[1] * input.width + input.start[0];
        const targetIndex = input.target[1] * input.width + input.target[0];
        expect(path[0]).toBe(targetIndex);
        expect(path[path.length - 1]).toBe(startIndex);
        for (let index = 1; index < path.length; index += 1) {
            const previous = path[index - 1] as number;
            const current = path[index] as number;
            const px = previous % input.width;
            const py = Math.floor(previous / input.width);
            const cx = current % input.width;
            const cy = Math.floor(current / input.width);
            expect(Math.abs(px - cx) + Math.abs(py - cy)).toBe(1);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = new Set((heatMethod.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(lines);
    });

    it("terminates and is deterministic across runs", () => {
        const signature = (frames: ReturnType<typeof collect>): string =>
            frames
                .map(
                    (frame) =>
                        `${frame.description}|${frame.codeLineNumber}|` +
                        frame.entities
                            .map((e) => `${e.id}:${e.label}:${e.state}:${(e.value as number).toFixed(6)}`)
                            .join(","),
                )
                .join("\n");
        expect(signature(collect())).toBe(signature(collect()));
    });
});
