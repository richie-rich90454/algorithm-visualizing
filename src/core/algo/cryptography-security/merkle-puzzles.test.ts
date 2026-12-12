/** merkle-puzzles.test.ts - Independent brute-force recovery, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./merkle-puzzles";
import type { VisualFrame } from "@/types";

const MARKER = 0xa5;

/** Independent keystream: the same LCG recurrence, written here from scratch. */
function keystream(seed: number, length: number): number[] {
    let state = (Math.imul(seed + 1, 2654435761) + 1) >>> 0;
    const out: number[] = [];
    for (let i = 0; i < length; i += 1) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        out.push((state >>> 24) & 0xff);
    }
    return out;
}

function decrypt(block: number, key: number): number {
    const stream = keystream(key, 3);
    const bytes = [(block >>> 16) & 0xff, (block >>> 8) & 0xff, block & 0xff];
    return (
        ((bytes[0]! ^ stream[0]!) << 16) |
        ((bytes[1]! ^ stream[1]!) << 8) |
        (bytes[2]! ^ stream[2]!)
    );
}

function checkFrames(frames: VisualFrame[], puzzles: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(puzzles);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Merkle puzzle key exchange", () => {
    it("recovers the chosen puzzle key by independent brute force", () => {
        const input = mod.defaultInput as { puzzles: number; keyBits: number; seed: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.puzzles);
        const last = frames[frames.length - 1]!.meta;
        const chosen = Number(last["chosen"]);
        const keySpace = Number(last["keySpace"]);
        const ciphertexts = last["ciphertexts"] as number[];
        const target = ciphertexts[chosen]!;

        let expectedKey = -1;
        let expectedSession = -1;
        for (let key = 0; key < keySpace; key += 1) {
            const plain = decrypt(target, key);
            if (((plain >>> 16) & 0xff) === MARKER && ((plain >>> 8) & 0xff) === chosen) {
                expectedKey = key;
                expectedSession = plain & 0xff;
                break;
            }
        }

        expect(expectedKey).toBeGreaterThanOrEqual(0);
        expect(Number(last["recoveredKey"])).toBe(expectedKey);
        expect(Number(last["attempts"])).toBe(expectedKey + 1);
        expect(Number(last["sessionKey"])).toBe(expectedSession);
        expect(Number(last["aliceKey"])).toBe(expectedSession);
        expect(Number(last["bobKey"])).toBe(expectedSession);
        expect(Number(last["eavesdropperWork"])).toBe(input.puzzles * keySpace);
    });

    it("keeps every puzzle ciphertext distinct and deterministic", () => {
        const input = mod.defaultInput as { puzzles: number; keyBits: number; seed: number };
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const ciphertexts = first[first.length - 1]!.meta["ciphertexts"] as number[];
        expect(new Set(ciphertexts).size).toBe(input.puzzles);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
