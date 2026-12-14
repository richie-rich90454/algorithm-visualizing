/**
 * voronoi-roadmap.test.ts – Independent distance field and ridge oracle,
 * path validity, clearance check, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./voronoi-roadmap";
import type { VisualFrame } from "@/types";

type Cell = [number, number];

interface Task {
    width: number;
    height: number;
    obstacles: Array<[number, number]>;
    start: [number, number];
    goal: [number, number];
}

const input = mod.defaultInput as Task;
const frames = (): VisualFrame[] => [...mod.run(input)];

function distanceField(task: Task): number[][] {
    const blocked = new Set(task.obstacles.map(([x, y]) => `${x},${y}`));
    const dist = Array.from({ length: task.height }, () => new Array<number>(task.width).fill(Infinity));
    const queue: Cell[] = [];
    for (const [x, y] of task.obstacles) {
        dist[y]![x] = 0;
        queue.push([x, y]);
    }
    while (queue.length > 0) {
        const [x, y] = queue.shift() as Cell;
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ] as Array<[number, number]>) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= task.width || ny >= task.height || blocked.has(`${nx},${ny}`)) {
                continue;
            }
            if ((dist[ny]![nx] as number) > (dist[y]![x] as number) + 1) {
                dist[ny]![nx] = (dist[y]![x] as number) + 1;
                queue.push([nx, ny]);
            }
        }
    }
    return dist;
}

function ridgeOracle(task: Task, dist: number[][]): Set<string> {
    const blocked = new Set(task.obstacles.map(([x, y]) => `${x},${y}`));
    const at = (x: number, y: number): number =>
        x >= 0 && y >= 0 && x < task.width && y < task.height ? (dist[y]![x] as number) : 0;
    const out = new Set<string>();
    for (let y = 0; y < task.height; y += 1) {
        for (let x = 0; x < task.width; x += 1) {
            if (blocked.has(`${x},${y}`)) {
                continue;
            }
            const d = at(x, y);
            if (!Number.isFinite(d) || d < 1) {
                continue;
            }
            const horizontal = d >= at(x - 1, y) && d >= at(x + 1, y) && (d > at(x - 1, y) || d > at(x + 1, y));
            const vertical = d >= at(x, y - 1) && d >= at(x, y + 1) && (d > at(x, y - 1) || d > at(x, y + 1));
            if (horizontal || vertical) {
                out.add(`${x},${y}`);
            }
        }
    }
    return out;
}

function bfsReachable(task: Task): boolean {
    const blocked = new Set(task.obstacles.map(([x, y]) => `${x},${y}`));
    const seen = new Set<string>([`${task.start[0]},${task.start[1]}`]);
    const queue: Cell[] = [task.start];
    while (queue.length > 0) {
        const [x, y] = queue.shift() as Cell;
        if (x === task.goal[0] && y === task.goal[1]) {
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
            const id = `${nx},${ny}`;
            if (
                nx >= 0 &&
                ny >= 0 &&
                nx < task.width &&
                ny < task.height &&
                !blocked.has(id) &&
                !seen.has(id)
            ) {
                seen.add(id);
                queue.push([nx, ny]);
            }
        }
    }
    return false;
}

describe("Voronoi Roadmap", () => {
    const list = frames();
    const last = list[list.length - 1] as VisualFrame;

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(Number(frame.meta.width) * Number(frame.meta.height));
            expect(frame.layout).toBe("grid");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("matches an independent distance and ridge oracle", () => {
        const dist = distanceField(input);
        const ridges = ridgeOracle(input, dist);
        expect(Number(last.meta.ridgeCount)).toBe(ridges.size);
        const path = String(last.meta.path)
            .split(";")
            .filter(Boolean)
            .map((entry) => entry.split(",").map(Number) as Cell);
        expect(path.length).toBeGreaterThan(0);
        const clearance = Math.min(...path.map(([x, y]) => dist[y]![x] as number));
        expect(Number(last.meta.minClearance)).toBe(clearance);
    });

    it("reports a feasible path with valid clearance", () => {
        expect(last.meta.found).toBe(true);
        expect(bfsReachable(input)).toBe(true);
        const path = String(last.meta.path)
            .split(";")
            .filter(Boolean)
            .map((entry) => entry.split(",").map(Number) as Cell);
        const blocked = new Set(input.obstacles.map(([x, y]) => `${x},${y}`));
        expect(path[0]).toEqual(input.start);
        expect(path[path.length - 1]).toEqual(input.goal);
        for (let index = 0; index + 1 < path.length; index += 1) {
            const [x, y] = path[index] as Cell;
            const [nx, ny] = path[index + 1] as Cell;
            expect(blocked.has(`${x},${y}`)).toBe(false);
            expect(Math.max(Math.abs(nx - x), Math.abs(ny - y))).toBeLessThanOrEqual(1);
            expect(nx === x && ny === y).toBe(false);
        }
        expect(Number(last.meta.minClearance)).toBeGreaterThan(0);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(list));
        expect(list.length).toBeGreaterThan(1);
    });
});
