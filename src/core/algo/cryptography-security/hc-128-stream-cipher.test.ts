/**
 * hc-128-stream-cipher.test.ts - Independent BigInt reference, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { hc128Initialize, hc128Keystream, hc128Word } from "./hc-128-stream-cipher";
import type { VisualFrame } from "@/types";

const MASK32 = (1n << 32n) - 1n;

function rot(value: bigint, shift: bigint, left: boolean): bigint {
    const s = BigInt(shift);
    const x = value & MASK32;
    if (left) {
        return ((x << s) | (x >> (32n - s))) & MASK32;
    }
    return ((x >> s) | (x << (32n - s))) & MASK32;
}

/** Independent HC-128 reference written with BigInt arithmetic. */
function referenceKeystream(key: number[], iv: number[], count: number): number[] {
    const W: bigint[] = new Array(1280).fill(0n);
    for (let i = 0; i < 4; i += 1) {
        W[i] = BigInt(key[i]! >>> 0);
        W[i + 4] = BigInt(iv[i]! >>> 0);
        W[i + 8] = BigInt(key[i]! >>> 0);
        W[i + 12] = BigInt(iv[i]! >>> 0);
    }
    const f1 = (x: bigint): bigint => (rot(x, 7n, false) ^ rot(x, 18n, false) ^ (x >> 3n)) & MASK32;
    const f2 = (x: bigint): bigint => (rot(x, 17n, false) ^ rot(x, 19n, false) ^ (x >> 10n)) & MASK32;
    for (let i = 16; i < 1280; i += 1) {
        W[i] = (f2(W[i - 2]!) + W[i - 7]! + f1(W[i - 15]!) + W[i - 16]! + BigInt(i)) & MASK32;
    }
    const P = W.slice(256, 768);
    const Q = W.slice(768, 1280);
    const g1 = (x: bigint, y: bigint, z: bigint): bigint => ((rot(x, 10n, false) ^ rot(z, 23n, false)) + rot(y, 8n, false)) & MASK32;
    const g2 = (x: bigint, y: bigint, z: bigint): bigint => ((rot(x, 10n, true) ^ rot(z, 23n, true)) + rot(y, 8n, true)) & MASK32;
    const h1 = (x: bigint): bigint => (Q[Number(x & 0xffn)]! + Q[256 + Number((x >> 16n) & 0xffn)]!) & MASK32;
    const h2 = (x: bigint): bigint => (P[Number(x & 0xffn)]! + P[256 + Number((x >> 16n) & 0xffn)]!) & MASK32;
    const at = (table: bigint[], index: number): bigint => table[((index % 512) + 512) % 512]!;

    for (let i = 0; i < 512; i += 1) {
        P[i] = ((P[i]! + g1(at(P, i - 3), at(P, i - 10), at(P, i - 511))) ^ h1(at(P, i - 12))) & MASK32;
    }
    for (let i = 0; i < 512; i += 1) {
        Q[i] = ((Q[i]! + g2(at(Q, i - 3), at(Q, i - 10), at(Q, i - 511))) ^ h2(at(Q, i - 12))) & MASK32;
    }

    const out: number[] = [];
    for (let i = 0; i < count; i += 1) {
        const j = i % 512;
        if (i % 1024 < 512) {
            P[j] = (P[j]! + g1(at(P, j - 3), at(P, j - 10), at(P, j - 511))) & MASK32;
            out.push(Number((h1(at(P, j - 12)) ^ P[j]!) & MASK32));
        } else {
            Q[j] = (Q[j]! + g2(at(Q, j - 3), at(Q, j - 10), at(Q, j - 511))) & MASK32;
            out.push(Number((h2(at(Q, j - 12)) ^ Q[j]!) & MASK32));
        }
    }
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(24);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.meta["cols"]).toBe(8);
    });
}

describe("HC-128 stream cipher", () => {
    const key = [0x0f1e2d3c, 0x4b5a6978, 0x8796a5b4, 0xc3d2e1f0];
    const iv = [0x12345678, 0x9abcdef0, 0x0fedcba9, 0x87654321];

    it("matches an independent BigInt reference for several key and IV pairs", () => {
        const cases: Array<{ key: number[]; iv: number[] }> = [
            { key, iv },
            { key: [0, 0, 0, 0], iv: [0, 0, 0, 0] },
            { key: [1, 2, 3, 4], iv: [5, 6, 7, 8] },
            { key: [0xffffffff, 0x80000000, 0x7fffffff, 0xdeadbeef], iv: [0x11111111, 0x22222222, 0x33333333, 0x44444444] },
        ];
        for (const testCase of cases) {
            const expected = referenceKeystream(testCase.key, testCase.iv, 12);
            const actual = hc128Keystream(testCase.key, testCase.iv, 12);
            expect(actual).toEqual(expected);
        }
    });

    it("exposes stateful helpers that agree with the batch wrapper", () => {
        const state = hc128Initialize(key, iv);
        const stepwise = Array.from({ length: 8 }, (_unused, i) => hc128Word(state, i));
        expect(stepwise).toEqual(hc128Keystream(key, iv, 8));
    });

    it("round-trips plaintext words through XOR", () => {
        const stream = hc128Keystream(key, iv, 6);
        const plaintext = [0, 1, 0xffffffff, 0x12345678, 42, 0x80000000];
        const ciphertext = plaintext.map((word, i) => (word ^ stream[i]!) >>> 0);
        const recovered = ciphertext.map((word, i) => (word ^ stream[i]!) >>> 0);
        expect(recovered).toEqual(plaintext.map((word) => word >>> 0));
    });

    it("produces well-formed frames and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });
});
