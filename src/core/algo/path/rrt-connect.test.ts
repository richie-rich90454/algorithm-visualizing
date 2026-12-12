/**
 * rrt-connect.test.ts – Path validity, reachability, and determinism tests.
 */

import { describe, expect, it } from "vitest";
import rrtConnect, { planRRTConnect } from "./rrt-connect";

type Rect = [number, number, number, number];

const OBSTACLES: Rect[] = [
    [70, 0, 28, 105],
    [160, 55, 28, 105],
    [45, 110, 45, 26],
];
const START: [number, number] = [10, 10];
const GOAL: [number, number] = [230, 150];

/** Independent dense-sampling collision check. */
function segmentClear(a: [number, number], b: [number, number], rects: Rect[]): boolean {
    const steps = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25));
    for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const x = a[0] + (b[0] - a[0]) * t;
        const y = a[1] + (b[1] - a[1]) * t;
        for (const [rx, ry, rw, rh] of rects) {
            if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) {
                return false;
            }
        }
    }
    return true;
}

/** Independent BFS on a coarse grid to decide reachability. */
function gridReachable(rects: Rect[], start: [number, number], goal: [number, number]): boolean {
    const resolution = 2;
    const cols = Math.ceil(240 / resolution);
    const rows = Math.ceil(160 / resolution);
    const blocked = (cx: number, cy: number): boolean => {
        const x = cx * resolution + resolution / 2;
        const y = cy * resolution + resolution / 2;
        return rects.some(([rx, ry, rw, rh]) => x >= rx && x <= rx + rw && y >= ry && y <= ry + rh);
    };
    const toCell = (p: [number, number]): [number, number] => [
        Math.floor(p[0] / resolution),
        Math.floor(p[1] / resolution),
    ];
    const [sx, sy] = toCell(start);
    const [gx, gy] = toCell(goal);
    const seen = new Set<string>([`${sx},${sy}`]);
    const queue: Array<[number, number]> = [[sx, sy]];
    while (queue.length > 0) {
        const [x, y] = queue.shift()!;
        if (x === gx && y === gy) {
            return true;
        }
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ] as Array<[number, number]>) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || blocked(nx, ny)) {
                continue;
            }
            const key = `${nx},${ny}`;
            if (!seen.has(key)) {
                seen.add(key);
                queue.push([nx, ny]);
            }
        }
    }
    return false;
}

describe("RRT-Connect", () => {
    it("finds a collision-free path on the default workspace", () => {
        const result = planRRTConnect({
            obstacles: OBSTACLES,
            start: START,
            goal: GOAL,
            bounds: [240, 160],
            step: 12,
            maxIterations: 600,
            seed: 20240117,
        });
        expect(result.success).toBe(true);
        expect(result.path[0]).toEqual(START);
        expect(result.path[result.path.length - 1]).toEqual(GOAL);
        for (let i = 1; i < result.path.length; i += 1) {
            expect(segmentClear(result.path[i - 1]!, result.path[i]!, OBSTACLES)).toBe(true);
        }
        const length = result.path
            .slice(1)
            .reduce(
                (sum, point, index) =>
                    sum + Math.hypot(point[0] - result.path[index]![0], point[1] - result.path[index]![1]),
                0,
            );
        expect(length).toBeGreaterThanOrEqual(Math.hypot(GOAL[0] - START[0], GOAL[1] - START[1]) - 1e-9);
    });

    it("fails when a full wall separates start from goal, matching grid reachability", () => {
        const wall: Rect[] = [[100, 0, 20, 160]];
        expect(gridReachable(wall, [10, 80], [230, 80])).toBe(false);
        const result = planRRTConnect({
            obstacles: wall,
            start: [10, 80],
            goal: [230, 80],
            bounds: [240, 160],
            step: 12,
            maxIterations: 400,
            seed: 7,
        });
        expect(result.success).toBe(false);
        expect(result.path).toEqual([]);
    });

    it("is deterministic in both the planner and the frames", () => {
        const input = rrtConnect.defaultInput as Parameters<typeof planRRTConnect>[0];
        const first = planRRTConnect(input);
        const second = planRRTConnect(input);
        expect(second).toEqual(first);
        expect([...rrtConnect.run(rrtConnect.defaultInput)]).toEqual([
            ...rrtConnect.run(rrtConnect.defaultInput),
        ]);
    });

    it("yields well-formed frames and terminates", () => {
        const generator = rrtConnect.run(rrtConnect.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(frames);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("point");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(rrtConnect.pseudocode?.length ?? 0);
            for (const edge of frame.edges) {
                expect(frame.entities.some((e) => e.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((e) => e.id === edge.targetId)).toBe(true);
            }
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
