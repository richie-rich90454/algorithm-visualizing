/**
 * weighted-union-find.test.ts - Incremental difference-constraint oracle, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./weighted-union-find";
import type { VisualFrame } from "@/types";

type Constraint = [number, number, number];

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Independent oracle: add constraints one at a time and check the component of
 * the new edge with a breadth-first potential assignment.
 */
function firstConflict(n: number, constraints: Constraint[]): number {
    const adj: Array<Array<[number, number]>> = Array.from({ length: n }, () => []);
    for (let index = 0; index < constraints.length; index += 1) {
        const [a, b, w] = constraints[index] as Constraint;
        adj[a]?.push([b, w]);
        adj[b]?.push([a, -w]);
        const value = new Map<number, number>([[a, 0]]);
        const queue = [a];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as number;
            for (const [v, d] of adj[u] ?? []) {
                if (!value.has(v)) {
                    value.set(v, (value.get(u) as number) + d);
                    queue.push(v);
                } else if (value.get(v) !== (value.get(u) as number) + d) {
                    return index;
                }
            }
        }
    }
    return -1;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
    });
}

describe("Weighted Union-Find", () => {
    it("reports the same first conflict as the incremental oracle", () => {
        const cases: Array<{ n: number; constraints: Constraint[] }> = [
            { n: 5, constraints: (mod.defaultInput as { constraints: Constraint[] }).constraints },
            { n: 4, constraints: [[0, 1, 2], [1, 2, 3], [0, 2, 5]] },
            { n: 4, constraints: [[0, 1, 2], [1, 2, 3], [0, 2, 4]] },
            { n: 6, constraints: [[0, 1, 1], [2, 3, 4], [1, 2, 2], [3, 0, 7]] },
            { n: 3, constraints: [[0, 1, 0], [0, 1, 0], [1, 2, 5]] },
        ];
        for (const testCase of cases) {
            const frames = framesFor({ n: testCase.n, constraints: testCase.constraints });
            checkFrames(frames);
            const last = frames[frames.length - 1];
            expect(last?.meta["conflict"]).toBe(firstConflict(testCase.n, testCase.constraints));
        }
    });

    it("produces potentials that satisfy every constraint when consistent", () => {
        const n = 6;
        const constraints: Constraint[] = [[0, 1, 2], [1, 2, -1], [2, 3, 4], [3, 4, 0], [4, 5, 3]];
        const frames = framesFor({ n, constraints });
        const last = frames[frames.length - 1];
        expect(last?.meta["conflict"]).toBe(-1);
        const values = last?.meta["values"] as number[];
        for (const [a, b, w] of constraints) {
            expect((values[b] as number) - (values[a] as number)).toBe(w);
        }
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(framesFor(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect(framesFor(mod.defaultInput)).toEqual(framesFor(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
