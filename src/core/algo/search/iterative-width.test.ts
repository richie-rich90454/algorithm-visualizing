/**
 * iterative-width.test.ts – Independent BFS oracle, plan validation, frame
 * shape, termination, determinism, and full pseudocode coverage.
 */

import { describe, expect, it } from "vitest";
import mod from "./iterative-width";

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

const GOAL = [0, 1, 2, 3];

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent move generator for the 2x2 puzzle. */
function moves(board: number[]): number[][] {
    const blank = board.indexOf(0);
    const row = Math.floor(blank / 2);
    const col = blank % 2;
    const result: number[][] = [];
    for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ] as Array<[number, number]>) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r > 1 || c < 0 || c > 1) continue;
        const next = r * 2 + c;
        const copy = [...board];
        [copy[blank], copy[next]] = [copy[next] as number, copy[blank] as number];
        result.push(copy);
    }
    return result;
}

function solvable(start: number[], goal: number[]): boolean {
    const key = (board: number[]) => board.join(",");
    const queue = [start];
    const seen = new Set([key(start)]);
    while (queue.length > 0) {
        const board = queue.shift() as number[];
        if (key(board) === key(goal)) return true;
        for (const next of moves(board)) {
            if (!seen.has(key(next))) {
                seen.add(key(next));
                queue.push(next);
            }
        }
    }
    return false;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("IterativeWidth", () => {
    it("matches the BFS oracle and returns a legal plan", () => {
        const rnd = seeded(1701);
        for (let trial = 0; trial < 24; trial += 1) {
            const start = [0, 1, 2, 3];
            for (let i = start.length - 1; i > 0; i -= 1) {
                const j = Math.floor(rnd() * (i + 1));
                [start[i], start[j]] = [start[j] as number, start[i] as number];
            }
            const frames = collect({ start, goal: GOAL });
            const final = frames[frames.length - 1]!;
            expect(Boolean(final.meta.solved)).toBe(solvable(start, GOAL));
            const plan = final.meta.plan as number[][];
            if (final.meta.solved) {
                expect(plan[0]).toEqual(start);
                expect(plan[plan.length - 1]).toEqual(GOAL);
                expect(Number(final.meta.planLength)).toBe(plan.length - 1);
                for (let index = 1; index < plan.length; index += 1) {
                    const options = moves(plan[index - 1] as number[]).map((board) =>
                        board.join(","),
                    );
                    expect(options).toContain((plan[index] as number[]).join(","));
                }
            } else {
                expect(plan).toEqual([]);
            }
        }
    });

    it("solves the default puzzle", () => {
        const frames = collect(mod.defaultInput);
        expect(Boolean(frames[frames.length - 1]!.meta.solved)).toBe(true);
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.meta).toBeDefined();
            expect(frame.entities.length).toBe(4);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^bar-/);
                expect(VALID.has(entity.state)).toBe(true);
            }
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((frame) => ({
                step: frame.stepNumber,
                description: frame.description,
                line: frame.codeLineNumber,
                labels: frame.entities.map((entity) => entity.label),
                states: frame.entities.map((entity) => entity.state),
                width: frame.meta.width,
                novelty: frame.meta.novelty,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});
