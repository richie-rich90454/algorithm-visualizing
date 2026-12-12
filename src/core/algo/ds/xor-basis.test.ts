/**
 * xor-basis.test.ts – Subset-enumeration oracle, frame shape, and determinism.
 *
 * The oracle enumerates every subset for small inputs, so it shares no code
 * with the incremental basis in the module.
 */

import { describe, expect, it } from "vitest";
import mod from "./xor-basis";

interface BasisInput {
    values: number[];
    bits?: number;
}

/** Independent oracle: enumerate all subset XORs. */
function subsetXors(values: number[]): Set<number> {
    const seen = new Set<number>([0]);
    for (const value of values) {
        for (const current of [...seen]) {
            seen.add(current ^ value);
        }
    }
    return seen;
}

function lastFrame(input: BasisInput) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1];
}

describe("XOR Basis", () => {
    it("matches the subset-enumeration maximum on the default input", () => {
        const input = mod.defaultInput as BasisInput;
        const span = subsetXors(input.values);
        const expected = Math.max(...span);
        expect(lastFrame(input)?.meta["maxXor"]).toBe(expected);
        expect(lastFrame(input)?.meta["rank"]).toBe(Math.log2(span.size));
    });

    it("matches the oracle on generated small inputs", () => {
        let seed = 987654321;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const n = Math.floor(random() % 9);
            const values = Array.from({ length: n }, () => random() % 32);
            const span = subsetXors(values);
            const frame = lastFrame({ values, bits: 5 });
            expect(frame?.meta["maxXor"], `trial ${trial}`).toBe(Math.max(...span));
            expect(frame?.meta["rank"]).toBe(Math.log2(span.size));
        }
    });

    it("handles an empty input and repeated values", () => {
        expect(lastFrame({ values: [] })?.meta["maxXor"]).toBe(0);
        expect(lastFrame({ values: [] })?.meta["rank"]).toBe(0);
        expect(lastFrame({ values: [7, 7, 7] })?.meta["rank"]).toBe(1);
        expect(lastFrame({ values: [7, 7, 7] })?.meta["maxXor"]).toBe(7);
    });

    it("emits well-formed frames that use every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const pseudo = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudo.length);
            used.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) {
            frames += 1;
        }
        expect(frames).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
