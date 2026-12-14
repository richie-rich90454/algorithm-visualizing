/**
 * splitsort.test.ts – Behavioral tests for Splitsort.
 */
import { describe, expect, it } from "vitest";
import mod from "./splitsort";

const collect = (input: unknown) => [...mod.run(input)];

const inputs: unknown[] = [
    [5, 1, 4, 2, 3],
    [1],
    [],
    [3, 3, 1, 2, 2],
    [9, 8, 7, 6, 5, 4, 3, 2, 1],
];

describe("Splitsort", () => {
    it("matches an independent oracle on the final array", () => {
        for (const input of inputs) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            expect(last).toBeDefined();
            const values = (last?.entities ?? []).map((entity) => Number(entity.value));
            expect(values).toEqual([...(input as number[])].sort((a, b) => a - b));
        }
    });

    it("emits well-shaped frames with in-range pseudocode indices", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frameData, index) => {
            expect(frameData.stepNumber).toBe(index);
            expect(Array.isArray(frameData.entities)).toBe(true);
            expect(Array.isArray(frameData.edges)).toBe(true);
            expect(frameData.layout).toBe("array");
            expect(typeof frameData.description).toBe("string");
            expect(frameData.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frameData.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            for (const entity of frameData.entities) {
                expect(typeof entity.id).toBe("string");
                expect(entity.type).toBe("bar");
                expect(typeof entity.label).toBe("string");
                expect(typeof entity.state).toBe("string");
            }
        });
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames.length).toBeLessThan(500);
    });

    it("is deterministic across runs", () => {
        for (const input of inputs) {
            expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        }
    });

    it("references every pseudocode line at least once on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frameData) => frameData.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
