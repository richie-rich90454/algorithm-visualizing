/**
 * mos-algorithm.test.ts – Contract and oracle checks for Mo's Algorithm.
 */

import { describe, expect, it } from "vitest";
import mos from "./mos-algorithm";

const collect = () => [...mos.run(mos.defaultInput)];

const distinctInRange = (array: number[], l: number, r: number): number =>
    new Set(array.slice(l, r + 1)).size;

describe("Mo's Algorithm", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mos.pseudocode?.length ?? 0);
            for (const entity of frame.entities) {
                expect(entity.metadata).toBeTypeOf("object");
                expect(entity.id.length).toBeGreaterThan(0);
            }
        });
    });

    it("matches a brute-force distinct-count oracle for every query", () => {
        const input = mos.defaultInput as { array: number[]; queries: Array<[number, number]> };
        const oracle = input.queries.map(([l, r]) => distinctInRange(input.array, l, r));
        const frames = collect();
        const last = frames.at(-1);
        expect(last?.meta.answers).toEqual(oracle);
        expect(last?.meta.moves).toBeGreaterThan(0);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mos.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("terminates with a bounded number of frames", () => {
        const frames = collect();
        expect(frames.length).toBeLessThan(500);
    });
});
