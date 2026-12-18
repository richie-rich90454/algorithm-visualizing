/** kinetic-sort.test.ts - Inversion oracle, frame shape, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./kinetic-sort";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function finalValues(frames: Frames): number[] {
    const last = frames[frames.length - 1]!;
    return last.entities.map((entity) => entity.value as number);
}

function inversionCount(values: number[]): number {
    let count = 0;
    for (let i = 0; i < values.length; i += 1) {
        for (let j = i + 1; j < values.length; j += 1) {
            if ((values[i] as number) > (values[j] as number)) {
                count += 1;
            }
        }
    }
    return count;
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
            expect(entity.id).toBeTruthy();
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

describe("KineticSort", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(frames[frames.length - 1]!.meta.swaps).toBe(
            inversionCount(mod.defaultInput as number[]),
        );
    });

    it("sorts random arrays and resolves exactly one event per inversion", () => {
        const random = seeded(2024);
        for (let trial = 0; trial < 60; trial += 1) {
            const length = 1 + Math.floor(random() * 10);
            const input = Array.from({ length }, () => Math.floor(random() * 13) - 6);
            const frames = collect(input);
            expect(finalValues(frames)).toEqual([...input].sort((a, b) => a - b));
            expect(frames[frames.length - 1]!.meta.swaps).toBe(inversionCount(input));
        }
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.entities.map((entity) => entity.value))).toEqual(
            second.map((frame) => frame.entities.map((entity) => entity.value)),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual(
            mod.pseudocode?.map((_, index) => index),
        );
    });

    it("handles an empty array and a single element", () => {
        expect(finalValues(collect([]))).toEqual([]);
        expect(finalValues(collect([42]))).toEqual([42]);
    });
});
