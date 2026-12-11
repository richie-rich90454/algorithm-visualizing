/** even-mansour-cipher.test.ts - Independent reference, bijection, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, { evenMansourEncrypt, publicPermutation } from "./even-mansour-cipher";
import type { VisualFrame } from "@/types";

/** Independent reference written as a fold over the round keys. */
function reference(plaintext: number, keys: number[], rounds: number): number {
    let state = plaintext & 0xff;
    for (let r = 0; r < rounds; r += 1) {
        state = state ^ (keys[r] ?? 0);
        const rotated = ((state << 3) & 0xff) | (state >> 5);
        state = rotated ^ (keys[r + 1] ?? 0);
    }
    return state & 0xff;
}

function checkFrames(frames: VisualFrame[], pseudocodeLength: number): void {
    expect(frames.length).toBeGreaterThan(3);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.entities.every((e) => e.value === 0 || e.value === 1)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudocodeLength);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(
        Array.from({ length: pseudocodeLength }, (_, i) => i),
    );
}

describe("Even-Mansour Cipher", () => {
    it("uses a bijective public permutation", () => {
        const seen = new Set<number>();
        for (let value = 0; value < 256; value += 1) {
            const mapped = publicPermutation(value);
            expect(mapped).toBeGreaterThanOrEqual(0);
            expect(mapped).toBeLessThan(256);
            seen.add(mapped);
        }
        expect(seen.size).toBe(256);
    });

    it("matches an independent reference on many blocks", () => {
        for (const plaintext of [0, 1, 90, 128, 255]) {
            for (const rounds of [1, 2, 3]) {
                const keys = [0x12, 0x34, 0x56, 0x78];
                const result = evenMansourEncrypt(plaintext, keys, rounds);
                expect(result.ciphertext).toBe(reference(plaintext, keys, rounds));
                expect(result.rounds.length).toBe(rounds);
                for (const entry of result.rounds) {
                    expect(entry.afterKey1).toBe((entry.before ^ (keys[entry.round] ?? 0)) & 0xff);
                    expect(entry.afterPermutation).toBe(publicPermutation(entry.afterKey1));
                    expect(entry.afterKey2).toBe(((entry.afterPermutation ^ (keys[entry.round + 1] ?? 0)) & 0xff));
                }
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, mod.pseudocode?.length ?? 0);
        const expected = reference(90, [18, 52, 86], 2);
        expect(frames[frames.length - 1]?.meta["ciphertext"]).toBe(expected);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
