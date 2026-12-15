/**
 * compact-genetic-algorithm.test.ts – Independent-oracle test for the Compact
 * Genetic Algorithm.
 *
 * The oracle is the known optimum of OneMax: the all-ones string. The test
 * also checks the probability bounds, frame shape, pseudocode coverage,
 * termination and determinism.
 */

import { describe, expect, it } from "vitest";
import cga from "./compact-genetic-algorithm";

const LENGTH = 10;

function frames(input: unknown = cga.defaultInput) {
    return [...cga.run(input)];
}

describe("Compact Genetic Algorithm", () => {
    it("emits well-formed frames", () => {
        const all = frames();
        const lineCount = cga.pseudocode?.length ?? 0;
        expect(all.length).toBeGreaterThan(0);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.meta).toBeTypeOf("object");
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (cga.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates", () => {
        let count = 0;
        for (const _frame of cga.run(cga.defaultInput)) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("keeps every probability inside the clamped range", () => {
        for (const frame of frames()) {
            const floor = Number(frame.meta["floor"]);
            const ceiling = Number(frame.meta["ceiling"]);
            for (const entity of frame.entities) {
                expect(entity.value as number).toBeGreaterThanOrEqual(floor - 1e-12);
                expect(entity.value as number).toBeLessThanOrEqual(ceiling + 1e-12);
            }
        }
    });

    it("matches the OneMax oracle: the decoded string is all ones", () => {
        const all = frames();
        const last = all[all.length - 1];
        const bits = String(last?.meta["bits"]);
        expect(bits).toHaveLength(LENGTH);
        expect(bits).toBe("1".repeat(LENGTH));
        expect(Number(last?.meta["ones"])).toBe(LENGTH);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
