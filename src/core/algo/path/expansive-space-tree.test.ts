/**
 * expansive-space-tree.test.ts - Checks the returned tree path against a
 * BFS shortest path and verifies determinism with the seeded PRNG.
 */

import { describe, expect, it } from "vitest";
import expansiveSpaceTree from "./expansive-space-tree";

interface Task {
    rows: number;
    cols: number;
    blocked: Array<[number, number]>;
    start: [number, number];
    goal: [number, number];
    samples: number;
    seed: number;
}

const collect = () => [...expansiveSpaceTree.run(expansiveSpaceTree.defaultInput)];

function bfs(task: Task): number {
    const blocked = new Set(task.blocked.map(([r, c]) => `${r},${c}`));
    const queue: Array<[[number, number], number]> = [[task.start, 0]];
    const seen = new Set<string>([`${task.start[0]},${task.start[1]}`]);
    const moves: Array<[number, number]> = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ];
    while (queue.length > 0) {
        const current = queue.shift();
        if (!current) {
            continue;
        }
        const [[r, c], d] = current;
        if (r === task.goal[0] && c === task.goal[1]) {
            return d;
        }
        for (const [dr, dc] of moves) {
            const nr = r + dr;
            const nc = c + dc;
            const key = `${nr},${nc}`;
            if (
                nr >= 0 &&
                nr < task.rows &&
                nc >= 0 &&
                nc < task.cols &&
                !blocked.has(key) &&
                !seen.has(key)
            ) {
                seen.add(key);
                queue.push([[nr, nc], d + 1]);
            }
        }
    }
    return Infinity;
}

describe("ExpansiveSpaceTree", () => {
    it("emits well-formed, sequential frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(expansiveSpaceTree.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(
                expansiveSpaceTree.pseudocode?.length ?? 0,
            );
            expect(frame.entities.length).toBeGreaterThan(0);
        });
    });

    it("returns a valid tree path no shorter than the BFS optimum", () => {
        const task = expansiveSpaceTree.defaultInput as Task;
        const frames = collect();
        const final = frames[frames.length - 1];
        expect(final?.meta.reached).toBe(true);

        const path = String(final?.meta.path ?? "")
            .split(">")
            .filter(Boolean)
            .map((cell) => cell.split(",").map(Number) as [number, number]);
        expect(path[0]).toEqual(task.start);
        expect(path[path.length - 1]).toEqual(task.goal);

        const blocked = new Set(task.blocked.map(([r, c]) => `${r},${c}`));
        for (let index = 0; index < path.length; index += 1) {
            const [r, c] = path[index] as [number, number];
            expect(blocked.has(`${r},${c}`)).toBe(false);
            if (index > 0) {
                const [pr, pc] = path[index - 1] as [number, number];
                expect(Math.abs(r - pr) + Math.abs(c - pc)).toBe(1);
            }
        }

        const distance = path.length - 1;
        expect(final?.meta.distance).toBe(distance);
        expect(distance).toBeGreaterThanOrEqual(bfs(task));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
