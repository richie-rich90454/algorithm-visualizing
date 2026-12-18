/**
 * quantum-fingerprinting.test.ts - Orthogonality oracle over all short pairs,
 * swap-test probabilities, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./quantum-fingerprinting";
import type { VisualFrame } from "@/types";

function bits(value: number, k: number): number[] {
    return Array.from({ length: k }, (_, position) => (value >>> (k - 1 - position)) & 1);
}

function referenceFingerprint(value: number, k: number): number[] {
    const size = 1 << k;
    const scale = 1 / Math.sqrt(size);
    return Array.from({ length: size }, (_, position) => {
        let parity = 0;
        let product = value & position;
        while (product !== 0) {
            parity ^= product & 1;
            product >>>= 1;
        }
        return parity ? -scale : scale;
    });
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)] as VisualFrame[];
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const size = Number(frame.meta["m"]);
        expect(frame.entities).toHaveLength(2 * size);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.entities.filter((entity) => entity.metadata["source"] === "x")).toHaveLength(
            size,
        );
        expect(frame.entities.filter((entity) => entity.metadata["source"] === "y")).toHaveLength(
            size,
        );
    });
    if (requireAllLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(used.size).toBe(mod.pseudocode?.length ?? 0);
    }
}

describe("Quantum fingerprinting", () => {
    it("gives orthogonal states for every distinct pair and identical states for equal pairs", () => {
        const k = 3;
        for (let x = 0; x < 1 << k; x += 1) {
            for (let y = 0; y < 1 << k; y += 1) {
                const final = framesFor({
                    x: bits(x, k).join(""),
                    y: bits(y, k).join(""),
                    rounds: 3,
                }).at(-1)!;
                const fx = referenceFingerprint(x, k);
                const fy = referenceFingerprint(y, k);
                const expected = fx.reduce(
                    (sum, amplitude, index) => sum + amplitude * fy[index]!,
                    0,
                );
                expect(Number(final.meta["innerProduct"])).toBeCloseTo(expected, 9);
                expect(expected).toBeCloseTo(x === y ? 1 : 0, 9);
                expect(Number(final.meta["swapTestZero"])).toBeCloseTo(x === y ? 1 : 0.5, 9);
                expect(Number(final.meta["errorProbability"])).toBeCloseTo(x === y ? 0 : 1 / 8, 12);
            }
        }
    });

    it("normalizes every fingerprint to unit length", () => {
        const final = framesFor({ x: "1101", y: "0011", rounds: 2 }).at(-1)!;
        for (const source of ["x", "y"]) {
            const amplitudes = (
                source === "x" ? final.meta["amplitudesX"] : final.meta["amplitudesY"]
            ) as number[];
            const norm = amplitudes.reduce((sum, amplitude) => sum + amplitude * amplitude, 0);
            expect(norm).toBeCloseTo(1, 12);
        }
    });

    it("reports the swap-test probability from the inner product", () => {
        const final = framesFor({ x: "101", y: "101", rounds: 5 }).at(-1)!;
        const inner = Number(final.meta["innerProduct"]);
        expect(Number(final.meta["swapTestZero"])).toBeCloseTo((1 + inner * inner) / 2, 12);
        expect(Number(final.meta["errorProbability"])).toBe(0);
    });

    it("is deterministic across runs", () => {
        const first = framesFor(mod.defaultInput).at(-1)!;
        const second = framesFor(mod.defaultInput).at(-1)!;
        expect(first.meta["innerProduct"]).toBe(second.meta["innerProduct"]);
        expect(first.meta["swapTestZero"]).toBe(second.meta["swapTestZero"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
