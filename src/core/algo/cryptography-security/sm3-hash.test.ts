/**
 * sm3-hash.test.ts - Independent SM3 reference, known vectors, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./sm3-hash";
import type { VisualFrame } from "@/types";

/** Independent, unoptimized SM3 written directly from the specification. */
function reference(text: string): string {
    const bytes = [...new TextEncoder().encode(text)];
    const bitLength = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const high = Math.floor(bitLength / 0x100000000);
    const low = bitLength >>> 0;
    for (const part of [high, low]) {
        bytes.push((part >>> 24) & 0xff, (part >>> 16) & 0xff, (part >>> 8) & 0xff, part & 0xff);
    }

    const rol = (x: number, n: number): number => {
        const s = n % 32;
        return s === 0 ? x >>> 0 : ((x << s) | (x >>> (32 - s))) >>> 0;
    };
    const v = [0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600, 0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e];

    for (let offset = 0; offset < bytes.length; offset += 64) {
        const words: number[] = [];
        for (let i = 0; i < 16; i += 1) {
            const p = offset + i * 4;
            words.push((((bytes[p]! << 24) | (bytes[p + 1]! << 16) | (bytes[p + 2]! << 8) | bytes[p + 3]!) >>> 0));
        }
        const ext = [...words];
        for (let j = 16; j < 68; j += 1) {
            const x = ext[j - 16]! ^ ext[j - 9]! ^ rol(ext[j - 3]!, 15);
            ext.push((x ^ rol(x, 15) ^ rol(x, 23) ^ rol(ext[j - 13]!, 7) ^ ext[j - 6]!) >>> 0);
        }
        let [a, b, c, d, e, f, g, h] = v as [number, number, number, number, number, number, number, number];
        for (let j = 0; j < 64; j += 1) {
            const t = j < 16 ? 0x79cc4519 : 0x7a879d8a;
            const ss1 = rol((rol(a, 12) + e + rol(t, j)) >>> 0, 7);
            const ss2 = ss1 ^ rol(a, 12);
            const ffj = j < 16 ? a ^ b ^ c : (a & b) | (a & c) | (b & c);
            const ggj = j < 16 ? e ^ f ^ g : (e & f) | (~e & g);
            const tt1 = (((ffj >>> 0) + d + ss2 + (ext[j]! ^ ext[j + 4]!)) >>> 0);
            const tt2 = (((ggj >>> 0) + h + ss1 + ext[j]!) >>> 0);
            d = c;
            c = rol(b, 9);
            b = a;
            a = tt1;
            h = g;
            g = rol(f, 19);
            f = e;
            const y = tt2;
            e = (y ^ rol(y, 9) ^ rol(y, 17)) >>> 0;
        }
        const working = [a, b, c, d, e, f, g, h];
        for (let i = 0; i < 8; i += 1) v[i] = (v[i]! ^ working[i]!) >>> 0;
    }
    return v.map((word) => word.toString(16).padStart(8, "0")).join("");
}

const digestOf = (text: string): string => {
    const frames = [...mod.run({ text })];
    return String(frames[frames.length - 1]?.meta["digest"]);
};

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(typeof frame.meta["digest"]).toBe("string");
    });
}

describe("SM3 Hash", () => {
    it("matches the published known-answer vectors", () => {
        expect(digestOf("abc")).toBe(
            "66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0",
        );
        expect(digestOf("abcd".repeat(16))).toBe(
            "debe9ff92275b8a138604889c18e5a4d6fdb70e5387e5765293dcba39c0c5732",
        );
    });

    it("agrees with an independent reference on assorted messages", () => {
        const messages = ["", "a", "abc", "message digest", "The quick brown fox", "SM3 hash", "x".repeat(64), "y".repeat(65)];
        for (const message of messages) {
            expect(digestOf(message)).toBe(reference(message));
        }
    });

    it("produces well-formed, deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        expect(second.map((frame) => frame.entities.map((entity) => entity.label))).toEqual(
            first.map((frame) => frame.entities.map((entity) => entity.label)),
        );
        expect(first[first.length - 1]?.entities.every((entity) => entity.state === "sorted")).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
