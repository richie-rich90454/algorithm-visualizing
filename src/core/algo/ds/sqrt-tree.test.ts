/** sqrt-tree.test.ts - RMQ oracle, frame shape, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./sqrt-tree";
import type { VisualFrame } from "@/types";

const framesOf = (input: unknown): VisualFrame[] => [...mod.run(input)];

const answersOf = (frames: VisualFrame[]): number[] =>
    ((frames[frames.length - 1]?.meta["answers"] as number[] | undefined) ?? []).slice();

const rmq = (values: number[], l: number, r: number): number => {
    let best = Infinity;
    for (let i = l; i <= r; i += 1) best = Math.min(best, values[i] as number);
    return best;
};

const checkFrames = (frames: VisualFrame[], requireAllLines = false): void => {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(["array", "grid"]).toContain(frame.layout);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        expect([...referenced].sort((a, b) => a - b)).toEqual(Array.from({ length: lines }, (_, i) => i));
    }
};

describe("Sqrt Tree", () => {
    it("matches a brute-force RMQ on the default input", () => {
        const input = mod.defaultInput as { values: number[]; queries: Array<[number, number]> };
        const frames = framesOf(input);
        checkFrames(frames, true);
        expect(answersOf(frames)).toEqual(input.queries.map(([l, r]) => rmq(input.values, l, r)));
    });

    it("matches brute force on randomized arrays and queries", () => {
        let seed = 987654321;
        const rand = (): number => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 1 + Math.floor(rand() * 30);
            const values = Array.from({ length: n }, () => Math.floor(rand() * 20) - 10);
            const queries = Array.from({ length: 8 }, () => {
                const a = Math.floor(rand() * n);
                const b = Math.floor(rand() * n);
                return [Math.min(a, b), Math.max(a, b)] as [number, number];
            });
            const frames = framesOf({ values, queries });
            checkFrames(frames);
            expect(answersOf(frames)).toEqual(queries.map(([l, r]) => rmq(values, l, r)));
        }
    });

    it("handles an empty array and is deterministic", () => {
        const empty = framesOf({ values: [], queries: [] });
        checkFrames(empty);
        expect(answersOf(empty)).toEqual([]);
        expect(JSON.stringify(framesOf(mod.defaultInput))).toBe(JSON.stringify(framesOf(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
