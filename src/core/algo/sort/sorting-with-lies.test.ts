/** sorting-with-lies.test.ts - Brute-force oracle under a lying comparator, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./sorting-with-lies";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function finalValues(frames: Frames): number[] {
    return frames[frames.length - 1]!.entities.map((entity) => entity.value as number);
}

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.edges)).toBe(true);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
            expect(Number.isFinite(entity.value as number)).toBe(true);
        });
    });
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("SortingWithLies", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(finalValues(frames)).toEqual([1, 2, 4, 7, 9]);
        expect(frames[frames.length - 1]!.meta.liesUsed).toBeLessThanOrEqual(1);
    });

    it("sorts random arrays while the adversary stays within its lie budget", () => {
        const random = seeded(99);
        for (let trial = 0; trial < 80; trial += 1) {
            const length = Math.floor(random() * 9);
            const input = Array.from({ length }, () => Math.floor(random() * 10) - 4);
            for (let lies = 0; lies <= 2; lies += 1) {
                const frames = collect({ array: input, lies });
                const last = frames[frames.length - 1]!;
                expect(finalValues(frames)).toEqual([...input].sort((a, b) => a - b));
                expect(last.meta.liesUsed as number).toBeLessThanOrEqual(lies);
            }
        }
    });

    it("agrees with plain insertion sort when no comparison lies", () => {
        const input = [4, 4, -1, 9, 0, 2];
        const frames = collect({ array: input, lies: 0 });
        expect(finalValues(frames)).toEqual([...input].sort((a, b) => a - b));
        expect(frames[frames.length - 1]!.meta.liesUsed).toBe(0);
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.rawComparisons)).toEqual(
            second.map((frame) => frame.meta.rawComparisons),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([0, 1, 2, 3, 4, 5]);
    });

    it("handles an empty array and a single element", () => {
        expect(finalValues(collect({ array: [], lies: 1 }))).toEqual([]);
        expect(finalValues(collect({ array: [8], lies: 2 }))).toEqual([8]);
    });
});
