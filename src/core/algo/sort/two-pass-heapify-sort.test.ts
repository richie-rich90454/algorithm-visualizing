/**
 * two-pass-heapify-sort.test.ts - Correctness against a brute-force reference,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import mod, { twoPassHeapifyValues } from "./two-pass-heapify-sort";

function framesFor(input: unknown) {
    return [...mod.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function valuesOf(frames: ReturnType<typeof framesFor>) {
    return (frames.at(-1)?.entities ?? []).map((entity) => entity.value as number);
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) expect(typeof entity.value).toBe("number");
    });
}

describe("JSort (Two-Pass Heapify)", () => {
    it("matches the brute-force reference and preserves the multiset", () => {
        const rand = lcg(24680);
        const cases: number[][] = [
            [5, 3, 8, 1, 9, 2, 7, 4, 6],
            [1, 2, 3, 4, 5],
            [5, 4, 3, 2, 1],
            [3, 3, 1, 1, 2, 2],
            [-5, 0, 12, -5, 8, -1],
            [7],
            [],
        ];
        for (let trial = 0; trial < 30; trial += 1) {
            const length = rand() % 20;
            cases.push(Array.from({ length }, () => (rand() % 40) - 20));
        }
        for (const input of cases) {
            const expected = [...input].sort((a, b) => a - b);
            expect(twoPassHeapifyValues(input)).toEqual(expected);
            const frames = framesFor(input);
            expect(valuesOf(frames)).toEqual(expected);
            checkFrameShape(frames);
            const multiset = [...input].sort((a, b) => a - b).join(",");
            for (const frame of frames) {
                const shown = frame.entities
                    .map((entity) => entity.value as number)
                    .sort((a, b) => a - b);
                expect(shown.join(",")).toBe(multiset);
            }
        }
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(5);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
        const generator = mod.run(mod.defaultInput);
        for (const _ of generator) void _;
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic: two runs produce identical frames", () => {
        expect(framesFor(mod.defaultInput)).toEqual(framesFor(mod.defaultInput));
    });

    it("does not mutate the caller's array", () => {
        const input = [3, 1, 2];
        framesFor(input);
        expect(input).toEqual([3, 1, 2]);
    });
});
