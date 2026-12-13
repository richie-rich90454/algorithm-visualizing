/**
 * dcj-sort.test.ts – Companion test for DCJ Sort.
 *
 * The oracle replays the operations recorded in frame metadata on its own copy
 * of the permutation, so the module's visuals are checked against an
 * independent simulation. It also verifies the fixed-prefix invariant.
 */

import { describe, expect, it } from "vitest";
import mod from "./dcj-sort";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function valuesOf(frame: ReturnType<typeof collect>[number]): number[] {
    return frame.entities.map((entity) => Number(entity.value));
}

function replay(input: number[]) {
    const arr = [...input];
    for (const frame of collect(input)) {
        const operation = frame.meta.operation;
        if (operation === "reversal") {
            const from = Number(frame.meta.from);
            const to = Number(frame.meta.to);
            expect(from).toBeGreaterThanOrEqual(to);
            const slice = arr.slice(to, from + 1).reverse().map((value) => -value);
            arr.splice(to, from - to + 1, ...slice);
        } else if (operation === "transposition") {
            const from = Number(frame.meta.from);
            const to = Number(frame.meta.to);
            expect(from).toBeGreaterThan(to);
            const [block] = arr.splice(from, 1);
            if (block !== undefined) arr.splice(to, 0, block);
        }
        expect(valuesOf(frame)).toEqual(arr);

        if (frame.codeLineNumber === 4) {
            const target = Number(frame.meta.target);
            for (let k = 0; k < target; k += 1) {
                expect(arr[k]).toBe(k + 1);
            }
        }
    }
    return arr;
}

describe("DcjSort", () => {
    it("replays to the identity with a sorted positive prefix after each step", () => {
        const input = mod.defaultInput as number[];
        const result = replay(input);
        expect(result).toEqual(input.map((_, index) => index + 1));
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toHaveLength(0);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("sorts signed permutations and terminates deterministically", () => {
        const cases: number[][] = [
            [1, 2, 3],
            [-1],
            [2, -1],
            [4, 3, 2, 1],
            [-4, 3, -2, 1],
        ];

        let seed = 0x1234abcd;
        const random = (): number => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 1 + Math.floor(random() * 5);
            const permutation = Array.from({ length: n }, (_, index) => index + 1);
            for (let i = n - 1; i > 0; i -= 1) {
                const j = Math.floor(random() * (i + 1));
                const tmp = permutation[i] as number;
                permutation[i] = permutation[j] as number;
                permutation[j] = tmp;
            }
            cases.push(permutation.map((value) => (random() < 0.5 ? -value : value)));
        }

        for (const input of cases) {
            const frames = collect(input);
            expect(frames.length).toBeGreaterThan(0);
            expect(frames.length).toBeLessThan(100);
            expect(replay(input)).toEqual(input.map((_, index) => index + 1));
            expect(JSON.stringify(collect(input))).toBe(JSON.stringify(frames));
        }
    });
});
