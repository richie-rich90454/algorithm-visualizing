/**
 * leapfrog-triejoin.test.ts - Brute-force intersection oracle, duplicate
 * handling, frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./leapfrog-triejoin";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], entityCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(entityCount);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent oracle: keep a value only if every list contains it. */
function bruteForce(lists: number[][]): number[] {
    if (lists.length === 0) return [];
    const first = Array.from(new Set(lists[0])).sort((a, b) => a - b);
    return first.filter((value) => lists.every((list) => list.includes(value)));
}

function intersectionOf(lists: number[][]): number[] {
    const frames = [...mod.run({ lists })];
    return frames[frames.length - 1]!.meta["intersection"] as number[];
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

describe("LeapfrogTriejoin", () => {
    it("agrees with brute force on hand-picked cases", () => {
        const cases = [
            [
                [1, 3, 5],
                [3, 5],
                [2, 3, 4],
            ],
            [
                [1, 2],
                [3, 4],
            ],
            [
                [5, 5, 1],
                [1, 5],
            ],
            [
                [2, 4, 6, 8],
                [2, 4, 6, 8],
                [2, 4, 6, 8],
            ],
            [[1], [1, 2], [1, 2, 3]],
        ];
        for (const lists of cases) {
            const frames = [...mod.run({ lists })];
            checkFrames(
                frames,
                lists.reduce((total, list) => total + new Set(list).size, 0),
            );
            expect(intersectionOf(lists)).toEqual(bruteForce(lists));
        }
    });

    it("agrees with brute force on random seeded lists", () => {
        const rand = mulberry32(99);
        for (let trial = 0; trial < 40; trial += 1) {
            const k = 2 + Math.floor(rand() * 4);
            const lists = Array.from({ length: k }, () =>
                Array.from({ length: Math.floor(rand() * 10) }, () => Math.floor(rand() * 12)),
            );
            expect(intersectionOf(lists)).toEqual(bruteForce(lists));
        }
    });

    it("is deterministic across repeated runs", () => {
        const input = {
            lists: [
                [1, 4, 9],
                [4, 9, 12],
                [2, 4, 9],
            ],
        };
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
