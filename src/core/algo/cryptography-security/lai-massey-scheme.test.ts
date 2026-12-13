/**
 * lai-massey-scheme.test.ts - Reference encryption, round-trip, avalanche,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lai-massey-scheme";
import type { VisualFrame } from "@/types";

const ROUNDS = 4;

function referenceF(difference: number, key: number): number {
    let value = (difference + key) & 0xff;
    value ^= value >>> 3;
    value = Math.imul(value, 0x45) & 0xff;
    value ^= value >>> 4;
    return (value + (difference ^ key)) & 0xff;
}

function referenceKeys(key: number): number[] {
    return Array.from({ length: ROUNDS }, (_, round) => (key >>> ((round * 3) % 16)) & 0xff);
}

/** Independent forward implementation of the round structure. */
function referenceEncrypt(block: number, key: number): number {
    let left = block >>> 8;
    let right = block & 0xff;
    for (const roundKey of referenceKeys(key)) {
        const delta = ((left - right) % 256 + 256) % 256;
        const mixed = referenceF(delta, roundKey);
        left = (left + mixed) & 0xff;
        right = (right + mixed) & 0xff;
    }
    return (left << 8) | right;
}

function hamming(a: number, b: number): number {
    let value = a ^ b;
    let count = 0;
    while (value !== 0) {
        count += value & 1;
        value >>>= 1;
    }
    return count;
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)] as VisualFrame[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities).toHaveLength(2);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.meta["rounds"]).toBe(ROUNDS);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length ?? 0);
}

describe("Lai-Massey round structure", () => {
    it("matches an independent forward implementation", () => {
        const cases: Array<[number, number]> = [
            [0x1234, 0xabcd],
            [0x0000, 0x0000],
            [0xffff, 0xffff],
            [0x8142, 0x5a5a],
            [0x00ff, 0x1234],
        ];
        for (const [block, key] of cases) {
            const frames = framesFor({ block, key });
            checkFrames(frames);
            const final = frames.at(-1)!;
            expect(final.meta["cipher"]).toBe(referenceEncrypt(block, key));
            expect(final.meta["recovered"]).toBe(block);
        }
    });

    it("preserves the half difference inside every round", () => {
        const frames = framesFor({ block: 0x1234, key: 0xabcd });
        const encryptRounds = frames.filter((frame) => frame.meta["phase"] === "encrypt" && frame.meta["round"] !== -1);
        for (const frame of encryptRounds) {
            const left = Number(frame.meta["left"]);
            const right = Number(frame.meta["right"]);
            const delta = Number(frame.meta["difference"]);
            expect(((left - right) % 256 + 256) % 256).toBe(delta);
        }
    });

    it("is a bijection on a sample of blocks", () => {
        const key = 0x2468;
        const seen = new Set<number>();
        for (let block = 0; block < 512; block += 1) {
            const frames = framesFor({ block, key });
            const cipher = Number(frames.at(-1)!.meta["cipher"]);
            expect(seen.has(cipher)).toBe(false);
            seen.add(cipher);
        }
    });

    it("diffuses a single-bit input change", () => {
        const key = 0x9e37;
        const base = referenceEncrypt(0x1357, key);
        let total = 0;
        for (let bit = 0; bit < 16; bit += 1) {
            const flipped = referenceEncrypt(0x1357 ^ (1 << bit), key);
            total += hamming(base, flipped);
        }
        expect(total / 16).toBeGreaterThan(4);
    });

    it("is deterministic across runs", () => {
        const first = framesFor({ block: 0x0f0f, key: 0x1111 }).at(-1)!;
        const second = framesFor({ block: 0x0f0f, key: 0x1111 }).at(-1)!;
        expect(first.meta["cipher"]).toBe(second.meta["cipher"]);
        expect(first.meta["recovered"]).toBe(second.meta["recovered"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(10);
        expect(generator.next().done).toBe(true);
    });
});
