/**
 * fuzzy-extractor.test.ts - Brute-force nearest-codeword oracle, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./fuzzy-extractor";
import type { VisualFrame } from "@/types";

/** Generator rows for the Hamming code, written independently of the module. */
const GENERATOR = [
    [1, 1, 1, 0, 0, 0, 0],
    [1, 0, 0, 1, 1, 0, 0],
    [0, 1, 0, 1, 0, 1, 0],
    [1, 1, 0, 1, 0, 0, 1],
];

function oracleEncode(message: number[]): number[] {
    const codeword = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 4; i += 1) {
        if (!message[i]) continue;
        for (let j = 0; j < 7; j += 1) {
            codeword[j] = (codeword[j] ?? 0) ^ (GENERATOR[i]?.[j] ?? 0);
        }
    }
    return codeword;
}

/** Decode by exhaustive nearest neighbor over all sixteen codewords. */
function oracleDecode(bits: number[]): number[] {
    let best = oracleEncode([0, 0, 0, 0]);
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 16; mask += 1) {
        const message = [mask & 1, (mask >> 1) & 1, (mask >> 2) & 1, (mask >> 3) & 1];
        const codeword = oracleEncode(message);
        const distance = codeword.reduce((sum, bit, i) => sum + (bit === bits[i] ? 0 : 1), 0);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = codeword;
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(7);
        expect(frame.meta["cols"]).toBe(7);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Fuzzy extractor", () => {
    it("reproduces the key for every input with at most one bit of noise", () => {
        const messages = [
            [1, 0, 1, 0],
            [0, 1, 1, 0],
            [1, 1, 1, 1],
            [0, 0, 0, 1],
        ];
        for (const message of messages) {
            for (let word = 0; word < 32; word += 1) {
                const input = Array.from({ length: 7 }, (_, i) => (word >> i) & 1);
                for (const errors of [[], [0], [1], [2], [3], [4], [5], [6]]) {
                    const frames = [...mod.run({ bits: input, message, errors })];
                    checkFrames(frames);
                    const final = frames[frames.length - 1]?.meta;
                    expect(final?.["match"]).toBe(true);
                    expect(final?.["key"]).toBe(final?.["keyPrime"]);

                    const codeword = oracleEncode(message);
                    const noisy = input.map((bit, i) => (errors.includes(i) ? bit ^ 1 : bit));
                    const mixed = noisy.map((bit, i) => bit ^ (input[i] ?? 0) ^ (codeword[i] ?? 0));
                    expect(oracleDecode(mixed)).toEqual(codeword);
                }
            }
        }
    });

    it("reports a mismatch when two bits of noise exceed the correction limit", () => {
        const frames = [...mod.run({ bits: [1, 0, 1, 1, 0, 0, 1], message: [1, 0, 1, 0], errors: [0, 1] })];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["match"]).toBe(false);
        expect(final?.["key"]).not.toBe(final?.["keyPrime"]);
    });

    it("references every pseudocode line on the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
