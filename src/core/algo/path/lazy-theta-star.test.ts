/**
 * lazy-theta-star.test.ts - Independent visibility-graph optimum, route
 * validity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lazy-theta-star";

type Point = [number, number];

function free(grid: number[][], x: number, y: number): boolean {
    return y >= 0 && y < grid.length && x >= 0 && x < (grid[0]?.length ?? 0) && grid[y]?.[x] === 0;
}

function visible(grid: number[][], a: Point, b: Point): boolean {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.05));
    for (let i = 0; i <= steps; i += 1) {
        const x = Math.round(a[0] + (dx * i) / steps);
        const y = Math.round(a[1] + (dy * i) / steps);
        if (!free(grid, x, y)) {
            return false;
        }
    }
    return true;
}

function dijkstra(points: Point[], weight: (a: Point, b: Point) => number): number {
    const index = new Map(points.map((p, i) => [p.join(","), i]));
    const dist = points.map(() => Infinity);
    dist[index.get(points[0]?.join(",") ?? "") ?? 0] = 0;
    const done = new Set<number>();
    while (done.size < points.length) {
        let best = -1;
        for (let i = 0; i < points.length; i += 1) {
            if (!done.has(i) && (best === -1 || dist[i]! < dist[best]!)) {
                best = i;
            }
        }
        if (best === -1 || !Number.isFinite(dist[best])) {
            break;
        }
        done.add(best);
        for (let j = 0; j < points.length; j += 1) {
            if (done.has(j)) {
                continue;
            }
            const w = weight(points[best] as Point, points[j] as Point);
            if (w < Infinity && dist[best]! + w < dist[j]!) {
                dist[j] = dist[best]! + w;
            }
        }
    }
    return dist[dist.length - 1] ?? Infinity;
}

/** Exact any-angle optimum: visibility graph over every free cell center. */
function optimalAnyAngle(grid: number[][], start: Point, goal: Point): number {
    const points: Point[] = [];
    for (let y = 0; y < grid.length; y += 1) {
        for (let x = 0; x < (grid[0]?.length ?? 0); x += 1) {
            if (free(grid, x, y)) {
                points.push([x, y]);
            }
        }
    }
    const si = points.findIndex((p) => p[0] === start[0] && p[1] === start[1]);
    const gi = points.findIndex((p) => p[0] === goal[0] && p[1] === goal[1]);
    if (si < 0 || gi < 0) {
        return Infinity;
    }
    const reordered = [points[si] as Point, ...points.filter((_, i) => i !== si && i !== gi), points[gi] as Point];
    return dijkstra(reordered, (a, b) => (visible(grid, a, b) ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity));
}

/** 8-connected grid A* optimum for comparison. */
function gridOptimum(grid: number[][], start: Point, goal: Point): number {
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const points: Point[] = [];
    for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
            if (free(grid, x, y)) {
                points.push([x, y]);
            }
        }
    }
    const index = new Map(points.map((p, i) => [p.join(","), i]));
    const si = index.get(start.join(","));
    const gi = index.get(goal.join(","));
    if (si === undefined || gi === undefined) {
        return Infinity;
    }
    const dist = points.map(() => Infinity);
    dist[si] = 0;
    const done = new Set<number>();
    while (done.size < points.length) {
        let best = -1;
        for (let i = 0; i < points.length; i += 1) {
            if (!done.has(i) && (best === -1 || dist[i]! < dist[best]!)) {
                best = i;
            }
        }
        if (best === -1 || !Number.isFinite(dist[best])) {
            break;
        }
        done.add(best);
        const [x, y] = points[best] as Point;
        for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
                if (dx === 0 && dy === 0) {
                    continue;
                }
                const j = index.get(`${x + dx},${y + dy}`);
                if (j === undefined || done.has(j)) {
                    continue;
                }
                const w = Math.hypot(dx, dy);
                if (dist[best]! + w < dist[j]!) {
                    dist[j] = dist[best]! + w;
                }
            }
        }
    }
    return dist[gi] ?? Infinity;
}

describe("Lazy Theta*", () => {
    const input = mod.defaultInput as { grid: number[][]; start: Point; goal: Point };

    it("reaches the goal with a route no cheaper than the any-angle optimum", () => {
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        expect(last?.meta["reached"]).toBe(true);
        const cost = last?.meta["goalCost"] as number;
        const optimum = optimalAnyAngle(input.grid, input.start, input.goal);
        expect(cost).toBeGreaterThanOrEqual(optimum - 1e-6);
        expect(cost).toBeLessThanOrEqual(gridOptimum(input.grid, input.start, input.goal) + 1e-6);
    });

    it("returns a route of free cells with visible consecutive segments", () => {
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        const route = String(last?.meta["route"] ?? "")
            .split("→")
            .filter(Boolean)
            .map((entry) => entry.split(",").map(Number) as Point);
        expect(route.length).toBeGreaterThan(1);
        expect(route[0]).toEqual(input.start);
        expect(route[route.length - 1]).toEqual(input.goal);
        for (const [x, y] of route) {
            expect(free(input.grid, x, y)).toBe(true);
        }
        for (let i = 0; i + 1 < route.length; i += 1) {
            expect(visible(input.grid, route[i] as Point, route[i + 1] as Point)).toBe(true);
        }
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
