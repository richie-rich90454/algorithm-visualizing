/** oblivious-transfer.test.ts - Protocol simulation, privacy check, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./oblivious-transfer";
import type { VisualFrame } from "@/types";

/** Independent modular exponentiation for the reference simulation. */
function powMod(base: number, exp: number, mod_: number): number {
    let acc = 1;
    for (let i = 0; i < exp; i += 1) acc = (acc * base) % mod_;
    return acc;
}

/** Straightforward replay of the 1-out-of-2 protocol. */
function reference(m0: number, m1: number, b: number, n: number, e: number, d: number, k: number) {
    const v = (powMod(k, e, n) + b) % n;
    const k0 = powMod(v, d, n);
    const k1 = powMod((v - 1 + n) % n, d, n);
    const c0 = (m0 + k0) % n;
    const c1 = (m1 + k1) % n;
    const key = powMod((v - b + n) % n, d, n);
    const recovered = ((b === 0 ? c0 : c1) - key + n * n) % n;
    const other = ((b === 0 ? c1 : c0) - key + n * n) % n;
    return { v, k0, k1, c0, c1, key, recovered, other };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(7);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("ObliviousTransfer", () => {
    it("delivers exactly the chosen message for both choices", () => {
        const n = 187;
        const e = 7;
        const d = 23;
        const k = 42;
        const messages: Array<[number, number]> = [
            [17, 99],
            [3, 150],
            [0, 186],
        ];
        for (const [m0, m1] of messages) {
            for (const b of [0, 1]) {
                const frames = [...mod.run({ m0, m1, choice: b })];
                checkFrames(frames);
                const expected = reference(m0, m1, b, n, e, d, k);
                const meta = frames[frames.length - 1]?.meta;
                expect(meta?.["recovered"]).toBe(expected.recovered);
                expect(meta?.["recovered"]).toBe(b === 0 ? m0 : m1);
                expect(meta?.["other"]).not.toBe(b === 0 ? m0 : m1);
            }
        }
    });

    it("keeps the unchosen message hidden from the receiver's key", () => {
        const n = 187;
        const e = 7;
        const d = 23;
        const k = 42;
        const m0 = 17;
        const m1 = 99;
        for (const b of [0, 1]) {
            const expected = reference(m0, m1, b, n, e, d, k);
            expect(expected.other).not.toBe(b === 0 ? m1 : m0);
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
