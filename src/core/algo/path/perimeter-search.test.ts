/**
 * perimeter-search.test.ts – Admissibility, exactness, and route validity.
 */

import { describe, expect, it } from "vitest";
import mod, { perimeterAStar, perimeterHeuristic } from "./perimeter-search";

const GRID = ["......", "..####", "......", "####..", "......", "......"];
const START: [number, number] = [0, 0];
const GOAL: [number, number] = [5, 5];

const key = (r: number, c: number): string => `${r},${c}`;
const parse = (k: string): [number, number] => {
    const [r, c] = k.split(",").map(Number);
    return [r ?? 0, c ?? 0];
};
const free = (r: number, c: number): boolean =>
    r >= 0 && c >= 0 && r < GRID.length && c < (GRID[r]?.length ?? 0) && GRID[r]?.[c] === ".";

function bfs(source: string): Map<string, number> {
    const dist = new Map<string, number>([[source, 0]]);
    const queue = [source];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        const [r, c] = parse(u);
        for (const [nr, nc] of [
            [r - 1, c],
            [r + 1, c],
            [r, c - 1],
            [r, c + 1],
        ] as Array<[number, number]>) {
            const v = key(nr, nc);
            if (free(nr, nc) && !dist.has(v)) {
                dist.set(v, (dist.get(u) as number) + 1);
                queue.push(v);
            }
        }
    }
    return dist;
}

describe("Perimeter Search", () => {
    const exact = bfs(key(GOAL[0], GOAL[1]));

    it("stores exact goal distances on the perimeter", () => {
        const { distGoal, perimeter } = perimeterHeuristic(GRID, GOAL, 2);
        expect(perimeter.length).toBeGreaterThan(0);
        for (const p of perimeter) expect(distGoal.get(p)).toBe(exact.get(p));
    });

    it("produces an admissible heuristic between Manhattan and the true distance", () => {
        const { h } = perimeterHeuristic(GRID, GOAL, 2);
        const goalKey = key(GOAL[0], GOAL[1]);
        for (const [k, d] of exact) {
            const hv = h.get(k);
            expect(hv).toBeDefined();
            const [r, c] = parse(k);
            const [gr, gc] = parse(goalKey);
            expect(hv as number).toBeLessThanOrEqual(d);
            expect(hv as number).toBeGreaterThanOrEqual(Math.abs(r - gr) + Math.abs(c - gc));
        }
    });

    it("returns an optimal, contiguous route", () => {
        const result = perimeterAStar(GRID, START, GOAL, 2);
        expect(result.cost).toBe(exact.get(key(START[0], START[1])));
        expect(result.path[0]).toBe(key(START[0], START[1]));
        expect(result.path[result.path.length - 1]).toBe(key(GOAL[0], GOAL[1]));
        for (let i = 1; i < result.path.length; i += 1) {
            const [ar, ac] = parse(result.path[i - 1] as string);
            const [br, bc] = parse(result.path[i] as string);
            expect(Math.abs(ar - br) + Math.abs(ac - bc)).toBe(1);
            expect(free(br, bc)).toBe(true);
        }
    });

    it("emits well-shaped frames", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(36);
            expect(frame.description.length).toBeGreaterThan(0);
            for (const entity of frame.entities) expect(entity.type).toBe("cell");
        }
        const last = frames[frames.length - 1] as (typeof frames)[number];
        expect(last.meta["cost"]).toBe(exact.get(key(START[0], START[1])));
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
    });
});
