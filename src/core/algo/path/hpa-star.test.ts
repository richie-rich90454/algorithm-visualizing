import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hpa-star";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

interface Task {
    rows: number;
    cols: number;
    walls: Array<[number, number]>;
    start: [number, number];
    goal: [number, number];
    cluster: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function parseRoute(frame: VisualFrame, cols: number): number[] {
    const route = String(frame.meta.route ?? "");
    if (route === "") return [];
    return route.split(";").map((pair) => {
        const [r, c] = pair.split(",").map(Number) as [number, number];
        return r * cols + c;
    });
}

/** Independent plain BFS shortest distance on the grid. */
function bfsOptimal(task: Task): number {
    const walls = new Set(task.walls.map(([r, c]) => r * task.cols + c));
    const start = task.start[0] * task.cols + task.start[1];
    const goal = task.goal[0] * task.cols + task.goal[1];
    const dist = new Map<number, number>([[start, 0]]);
    const queue = [start];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head] as number;
        if (u === goal) return dist.get(u) as number;
        const r = Math.floor(u / task.cols);
        const c = u % task.cols;
        for (const [nr, nc] of [
            [r - 1, c],
            [r + 1, c],
            [r, c - 1],
            [r, c + 1],
        ] as Array<[number, number]>) {
            if (nr < 0 || nr >= task.rows || nc < 0 || nc >= task.cols) continue;
            const v = nr * task.cols + nc;
            if (walls.has(v) || dist.has(v)) continue;
            dist.set(v, (dist.get(u) as number) + 1);
            queue.push(v);
        }
    }
    return -1;
}

function validateRoute(task: Task, route: number[]): void {
    const walls = new Set(task.walls.map(([r, c]) => r * task.cols + c));
    expect(route.length).toBeGreaterThan(0);
    expect(route[0]).toBe(task.start[0] * task.cols + task.start[1]);
    expect(route.at(-1)).toBe(task.goal[0] * task.cols + task.goal[1]);
    for (let i = 0; i < route.length; i += 1) {
        const cell = route[i] as number;
        expect(walls.has(cell)).toBe(false);
        if (i === 0) continue;
        const prev = route[i - 1] as number;
        const dr = Math.abs(Math.floor(prev / task.cols) - Math.floor(cell / task.cols));
        const dc = Math.abs((prev % task.cols) - (cell % task.cols));
        expect(dr + dc).toBe(1);
    }
}

function taskFrom(input: Record<string, unknown>): Task {
    const walls = (input.walls as Array<[number, number]>) ?? [];
    return {
        rows: input.rows as number,
        cols: input.cols as number,
        walls,
        start: input.start as [number, number],
        goal: input.goal as [number, number],
        cluster: input.cluster as number,
    };
}

describe("Hierarchical A* (HPA*)", () => {
    it("returns a valid route on the default map that is no shorter than optimal", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const final = collect(mod.defaultInput).at(-1) as VisualFrame;
        const route = parseRoute(final, task.cols);
        validateRoute(task, route);
        const optimal = bfsOptimal(task);
        expect(Number(final.meta.distance)).toBe(route.length - 1);
        expect(Number(final.meta.distance)).toBeGreaterThanOrEqual(optimal);
    });

    it("is optimal on an empty grid", () => {
        const task: Task = {
            rows: 6,
            cols: 6,
            walls: [],
            start: [0, 0],
            goal: [5, 5],
            cluster: 3,
        };
        const final = collect(task).at(-1) as VisualFrame;
        const route = parseRoute(final, task.cols);
        validateRoute(task, route);
        expect(Number(final.meta.distance)).toBe(bfsOptimal(task));
        expect(bfsOptimal(task)).toBe(10);
    });

    it("returns valid routes on random grids", () => {
        let seed = 808080;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const rows = 5 + (rand() % 4);
            const cols = 5 + (rand() % 4);
            const start: [number, number] = [0, 0];
            const goal: [number, number] = [rows - 1, cols - 1];
            const walls: Array<[number, number]> = [];
            for (let r = 0; r < rows; r += 1) {
                for (let c = 0; c < cols; c += 1) {
                    const isEnd =
                        (r === start[0] && c === start[1]) || (r === goal[0] && c === goal[1]);
                    if (!isEnd && rand() % 100 < 25) walls.push([r, c]);
                }
            }
            const task: Task = { rows, cols, walls, start, goal, cluster: 2 + (rand() % 3) };
            const optimal = bfsOptimal(task);
            const final = collect(task).at(-1) as VisualFrame;
            if (optimal < 0) {
                expect(Number(final.meta.distance)).toBe(-1);
                continue;
            }
            const route = parseRoute(final, task.cols);
            validateRoute(task, route);
            expect(Number(final.meta.distance)).toBe(route.length - 1);
            expect(Number(final.meta.distance)).toBeGreaterThanOrEqual(optimal);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
