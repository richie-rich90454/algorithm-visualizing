/** simon-algorithm.test.ts - Analytic distribution oracle, equations, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./simon-algorithm";
import type { VisualFrame } from "@/types";

const SIZE = 8;

function parity(a: number, b: number): number {
    let value = a & b;
    let count = 0;
    while (value > 0) {
        count ^= value & 1;
        value >>= 1;
    }
    return count;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(SIZE);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("SimonAlgorithm", () => {
    it("recovers every nonzero three-bit secret", () => {
        for (const secret of [1, 2, 3, 4, 5, 6, 7]) {
            const frames = [...mod.run({ secret })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["secret"]).toBe(secret);
            const equations = meta?.["equations"] as number[];
            expect(equations.length).toBeGreaterThan(1);
            for (const z of equations) expect(parity(z, secret)).toBe(0);
        }
    });

    it("produces the analytic outcome distribution after the second Hadamard layer", () => {
        const secret = 5;
        const frames = [...mod.run({ secret })];
        const valid = [0, 1, 2, 3, 4, 5, 6, 7].filter((z) => parity(z, secret) === 0);
        const expected = 1 / valid.length;
        const layers = frames.filter((frame) => frame.codeLineNumber === 2);
        expect(layers.length).toBeGreaterThan(0);
        for (const frame of layers) {
            const probabilities = frame.meta["probabilities"] as number[];
            probabilities.forEach((probability, z) => {
                if (valid.includes(z)) expect(probability).toBeCloseTo(expected, 12);
                else expect(probability).toBeCloseTo(0, 12);
            });
        }
    });

    it("builds a two-to-one oracle with the secret as its only period", () => {
        const secret = 5;
        const frames = [...mod.run({ secret })];
        const f = frames[0]?.meta["f"] as number[];
        expect(new Set(f).size).toBe(SIZE / 2);
        for (let x = 0; x < SIZE; x += 1) {
            expect(f[x]).toBe(f[x ^ secret]);
            if (x < (x ^ secret)) {
                const others = [0, 1, 2, 3, 4, 5, 6, 7].filter(
                    (y) => y !== x && y !== (x ^ secret),
                );
                for (const y of others) expect(f[y]).not.toBe(f[x]);
            }
        }
    });

    it("produces identical frames on repeated runs", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
