/**
 * hash-flooding-attack.test.ts - Independent BigInt hash oracle, collision
 * invariants, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, {
    bucketHistogram,
    collidingKeys,
    polynomialHash,
    randomKeys,
} from "./hash-flooding-attack";
import type { VisualFrame } from "@/types";

/** Independent 32-bit polynomial hash using BigInt arithmetic. */
function referenceHash(text: string): bigint {
    let hash = 0n;
    for (const ch of text) {
        hash = (hash * 31n + BigInt(ch.charCodeAt(0))) % (1n << 32n);
    }
    return hash;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("hash-flooding-attack", () => {
    it("matches the BigInt oracle for the polynomial hash", () => {
        const samples = ["Aa", "BB", "AaAa", "BBBB", "AaBB", "hello", ""];
        for (const text of samples) {
            expect(BigInt(polynomialHash(text))).toBe(referenceHash(text));
        }
        expect(polynomialHash("Aa")).toBe(polynomialHash("BB"));
    });

    it("generates 2^k distinct keys with one shared hash", () => {
        for (let blocks = 1; blocks <= 9; blocks += 1) {
            const keys = collidingKeys(blocks);
            expect(keys.length).toBe(1 << blocks);
            expect(new Set(keys).size).toBe(keys.length);
            const hashes = new Set(keys.map((key) => polynomialHash(key)));
            expect(hashes.size).toBe(1);
            expect(BigInt([...hashes][0]!)).toBe(referenceHash(keys[0]!));
            expect(keys.every((key) => key.length === 2 * blocks)).toBe(true);
        }
    });

    it("concentrates the colliding family in one bucket", () => {
        const buckets = 32;
        const keys = collidingKeys(8);
        const histogram = bucketHistogram(keys, buckets);
        expect(histogram.reduce((a, b) => a + b, 0)).toBe(keys.length);
        expect(Math.max(...histogram)).toBe(keys.length);
        expect(histogram.filter((value) => value > 0)).toHaveLength(1);
        const random = bucketHistogram(randomKeys(keys.length, 16), buckets);
        expect(random.reduce((a, b) => a + b, 0)).toBe(keys.length);
        expect(Math.max(...random)).toBeLessThan(keys.length);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
