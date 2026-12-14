/**
 * md4-hash.test.ts - Published vectors, independent reference, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./md4-hash";

/** Independently written MD4 used as the oracle. */
function reference(text: string): string {
    const bytes = [...text].map((ch) => ch.charCodeAt(0) & 0xff);
    const msg = bytes.slice();
    msg.push(0x80);
    while (msg.length % 64 !== 56) msg.push(0);
    const bits = bytes.length * 8;
    for (let i = 0; i < 8; i += 1) msg.push(i < 4 ? (bits >>> (8 * i)) & 0xff : 0);

    let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
    const rot = (v: number, s: number): number => ((v << s) | (v >>> (32 - s))) >>> 0;

    for (let offset = 0; offset < msg.length; offset += 64) {
        const x: number[] = [];
        for (let i = 0; i < 16; i += 1) {
            const b = offset + 4 * i;
            x.push((msg[b]! | (msg[b + 1]! << 8) | (msg[b + 2]! << 16) | (msg[b + 3]! << 24)) >>> 0);
        }
        let [a, b, c, d] = h as [number, number, number, number];

        for (let i = 0; i < 16; i += 1) {
            const s = [3, 7, 11, 19][i % 4]!;
            const t = rot((a + ((b & c) | (~b & d)) + x[i]!) >>> 0, s);
            a = d; d = c; c = b; b = t;
        }
        const order2 = [0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15];
        for (let i = 0; i < 16; i += 1) {
            const s = [3, 5, 9, 13][i % 4]!;
            const t = rot((a + ((b & c) | (b & d) | (c & d)) + x[order2[i]!]! + 0x5a827999) >>> 0, s);
            a = d; d = c; c = b; b = t;
        }
        const order3 = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];
        for (let i = 0; i < 16; i += 1) {
            const s = [3, 9, 11, 15][i % 4]!;
            const t = rot((a + (b ^ c ^ d) + x[order3[i]!]! + 0x6ed9eba1) >>> 0, s);
            a = d; d = c; c = b; b = t;
        }
        h = [(h[0]! + a) >>> 0, (h[1]! + b) >>> 0, (h[2]! + c) >>> 0, (h[3]! + d) >>> 0];
    }

    return h
        .map((word) => [0, 8, 16, 24].map((shift) => ((word >>> shift) & 0xff).toString(16).padStart(2, "0")).join(""))
        .join("");
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function digestOf(input: unknown): string {
    const frames = [...mod.run(input)];
    checkFrames(frames);
    return String(frames[frames.length - 1]?.meta["digest"] ?? "");
}

describe("MD4 message digest", () => {
    it("matches the published RFC 1320 test vectors", () => {
        expect(digestOf({ text: "" })).toBe("31d6cfe0d16ae931b73c59d7e0c089c0");
        expect(digestOf({ text: "abc" })).toBe("a448017aaf21d8525fc10ae87aa6729d");
    });

    it("matches an independent implementation across block boundaries", () => {
        const cases = [
            "a",
            "message digest",
            "x".repeat(55),
            "x".repeat(56),
            "x".repeat(64),
            "x".repeat(100),
            "The quick brown fox jumps over the lazy dog",
        ];
        for (const text of cases) {
            expect(digestOf({ text })).toBe(reference(text));
        }
    });

    it("references every pseudocode line during the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
