/**
 * subgoal-graphs.test.ts – Full-grid BFS oracle and frame tests.
 */

import { describe, expect, it } from "vitest";
import subgoalGraphs, { subgoalSearch } from "./subgoal-graphs";

type Point = [number, number];

/** Independent plain BFS over the whole grid. */
function gridDistance(
    width: number,
    height: number,
    obstacles: Point[],
    start: Point,
    goal: Point,
): number {
    const blocked = new Set(obstacles.map(([x, y]) => `${x},${y}`));
    if (blocked.has(`${start[0]},${start[1]}`) || blocked.has(`${goal[0]},${goal[1]}`)) {
        return -1;
    }
    const dist = new Map<string, number>([[`${start[0]},${start[1]}`, 0]]);
    const queue: Point[] = [start];
    while (queue.length > 0) {
        const [x, y] = queue.shift()!;
        const d = dist.get(`${x},${y}`)!;
        if (x === goal[0] && y === goal[1]) {
            return d;
        }
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ] as Point[]) {
            const nx = x + dx;
            const ny = y + dy;
            const k = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height || blocked.has(k) || dist.has(k)) {
                continue;
            }
            dist.set(k, d + 1);
            queue.push([nx, ny]);
        }
    }
    return -1;
}

function lcg(seed: number): () => number {
    let state = seed >>> 0 || 1;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("Subgoal Graphs", () => {
    it("matches the full-grid BFS distance on the default maze", () => {
        const input = subgoalGraphs.defaultInput as {
            width: number;
            height: number;
            obstacles: Point[];
            start: Point;
            goal: Point;
        };
        const result = subgoalSearch(input);
        const truth = gridDistance(input.width, input.height, input.obstacles, input.start, input.goal);
        expect(result.distance).toBe(truth);
    });

    it("matches BFS on many random small grids", () => {
        const random = lcg(424242);
        for (let trial = 0; trial < 40; trial += 1) {
            const width = 6;
            const height = 5;
            const obstacles: Point[] = [];
            for (let x = 0; x < width; x += 1) {
                for (let y = 0; y < height; y += 1) {
                    if (random() < 0.25) {
                        obstacles.push([x, y]);
                    }
                }
            }
            const start: Point = [0, 0];
            const goal: Point = [width - 1, height - 1];
            const filtered = obstacles.filter(
                ([x, y]) => !(x === start[0] && y === start[1]) && !(x === goal[0] && y === goal[1]),
            );
            const truth = gridDistance(width, height, filtered, start, goal);
            const result = subgoalSearch({ width, height, obstacles: filtered, start, goal });
            expect(result.distance).toBe(truth);
        }
    });

    it("returns a valid simple path whose length matches the distance", () => {
        const input = subgoalGraphs.defaultInput as {
            width: number;
            height: number;
            obstacles: Point[];
            start: Point;
            goal: Point;
        };
        const result = subgoalSearch(input);
        expect(result.path[0]).toEqual(input.start);
        expect(result.path[result.path.length - 1]).toEqual(input.goal);
        expect(result.path.length - 1).toBe(result.distance);
        const blocked = new Set(input.obstacles.map(([x, y]) => `${x},${y}`));
        const seen = new Set<string>();
        for (const [index, point] of result.path.entries()) {
            expect(blocked.has(`${point[0]},${point[1]}`)).toBe(false);
            expect(seen.has(`${point[0]},${point[1]}`)).toBe(false);
            seen.add(`${point[0]},${point[1]}`);
            if (index > 0) {
                const previous = result.path[index - 1]!;
                expect(Math.abs(previous[0] - point[0]) + Math.abs(previous[1] - point[1])).toBe(1);
            }
        }
    });

    it("reports unreachable when a wall separates the grid", () => {
        const width = 7;
        const height = 5;
        const obstacles: Point[] = [];
        for (let y = 0; y < height; y += 1) {
            obstacles.push([3, y]);
        }
        const result = subgoalSearch({ width, height, obstacles, start: [0, 0], goal: [6, 4] });
        expect(result.distance).toBe(-1);
        expect(result.path).toEqual([]);
    });

    it("yields well-formed frames and terminates", () => {
        const generator = subgoalGraphs.run(subgoalGraphs.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(frames);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(subgoalGraphs.pseudocode?.length ?? 0);
            for (const edge of frame.edges) {
                expect(frame.entities.some((e) => e.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((e) => e.id === edge.targetId)).toBe(true);
            }
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("is deterministic for the same input", () => {
        const first = [...subgoalGraphs.run(subgoalGraphs.defaultInput)];
        const second = [...subgoalGraphs.run(subgoalGraphs.defaultInput)];
        expect(second).toEqual(first);
    });
});
