/**
 * dwa-star.test.ts – BFS oracle, path validity, shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import dwaStar from "./dwa-star";

interface DWAInput {
    width: number;
    height: number;
    walls: Array<[number, number]>;
    start: [number, number];
    goal: [number, number];
    weights: number[];
}

const input = dwaStar.defaultInput as DWAInput;

const bfsDistance = (): number => {
    const blocked = new Set(input.walls.map(([x, y]) => `${x},${y}`));
    const startKey = `${input.start[0]},${input.start[1]}`;
    const goalKey = `${input.goal[0]},${input.goal[1]}`;
    const distance = new Map<string, number>([[startKey, 0]]);
    const queue = [startKey];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        if (current === goalKey) {
            return distance.get(current) ?? 0;
        }
        const [x, y] = current.split(",").map(Number);
        for (const [dx, dy] of [
            [1, 0],
            [0, 1],
            [-1, 0],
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
                blocked.has(key) ||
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

const collect = () => [...dwaStar.run(dwaStar.defaultInput)];

describe("DWAStar", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(3);
        const lineCount = dwaStar.pseudocode?.length ?? 0;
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

    it("returns the BFS-optimal path at w = 1", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const path = last?.meta.path as string[];
        expect(path.length - 1).toBe(bfsDistance());

        const blocked = new Set(input.walls.map(([x, y]) => `${x},${y}`));
        expect(path[0]).toBe(`${input.start[0]},${input.start[1]}`);
        expect(path[path.length - 1]).toBe(`${input.goal[0]},${input.goal[1]}`);
        for (let index = 1; index < path.length; index += 1) {
            const [px, py] = (path[index - 1] as string).split(",").map(Number);
            const [cx, cy] = (path[index] as string).split(",").map(Number);
            expect(blocked.has(path[index] as string)).toBe(false);
            expect(Math.abs((px ?? 0) - (cx ?? 0)) + Math.abs((py ?? 0) - (cy ?? 0))).toBe(1);
        }
    });

    it("never worsens the incumbent", () => {
        const lengths = collect()
            .map((frame) => frame.meta.incumbent)
            .filter((value): value is number => typeof value === "number");
        for (let index = 1; index < lengths.length; index += 1) {
            expect(lengths[index] as number).toBeLessThanOrEqual(lengths[index - 1] as number);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = new Set((dwaStar.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(lines);
    });

    it("terminates and is deterministic across runs", () => {
        const signature = (frames: ReturnType<typeof collect>): string =>
            frames
                .map(
                    (frame) =>
                        `${frame.description}|${frame.codeLineNumber}|` +
                        frame.entities.map((e) => `${e.id}:${e.label}:${e.state}`).join(","),
                )
                .join("\n");
        expect(signature(collect())).toBe(signature(collect()));
    });
});
