/**
 * dghv-homomorphic-encryption.test.ts - Plaintext circuit oracle, noise invariants,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./dghv-homomorphic-encryption";
import type { VisualFrame } from "@/types";

interface WireMeta {
    id: string;
    c: string;
    bit: number;
    noise: string;
}

const wiresOf = (frame: VisualFrame): WireMeta[] => frame.meta["wires"] as unknown as WireMeta[];

/** Plaintext evaluation of the demo circuit, independent of any ciphertext. */
function oracle(a: number, b: number, c: number): Record<string, number> {
    const t1 = a ^ b;
    const t2 = t1 & c;
    const t3 = t2 ^ 1;
    const t4 = t1 & t3;
    return { a, b, c, t1, t2, t3, t4 };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("DGHV Homomorphic Encryption", () => {
    it("keeps every wire's ciphertext consistent with its bit and noise", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const p = BigInt(String(frames[0]?.meta["p"]));
        for (const frame of frames) {
            for (const wire of wiresOf(frame)) {
                const c = BigInt(wire.c);
                let residue = c % p;
                if (residue < 0n) residue += p;
                if (residue * 2n > p) residue -= p;
                expect(residue).toBe(BigInt(wire.noise));
                expect(Number(((residue % 2n) + 2n) % 2n)).toBe(wire.bit);
                expect(residue * 2n > -p && residue * 2n < p).toBe(true);
            }
        }
    });

    it("evaluates the circuit to the same bits as a plaintext oracle", () => {
        const input = mod.defaultInput as { bits: Record<string, number> };
        const expected = oracle(input.bits["a"] ?? 0, input.bits["b"] ?? 0, input.bits["c"] ?? 0);
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1];
        const wires = wiresOf(final);
        for (const wire of wires) {
            expect(wire.bit).toBe(expected[wire.id]);
        }
    });

    it("produces identical frames for identical input", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        const shape = (frames: VisualFrame[]) =>
            frames.map((frame) => ({
                description: frame.description,
                line: frame.codeLineNumber,
                entities: frame.entities.map((entity) => [entity.id, entity.label, entity.value]),
            }));
        checkFrames(first);
        expect(shape(second)).toEqual(shape(first));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
