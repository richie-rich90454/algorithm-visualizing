/**
 * aont-package-transform.test.ts - Independent encode oracle, all-or-nothing
 * corruption behavior, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./aont-package-transform";
import type { VisualFrame } from "@/types";

const KEY = 0x12345678;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBeGreaterThanOrEqual(3);
        expect(frame.meta["cols"]).toBeGreaterThan(0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length ?? 0);
}

/** Independent FNV-1a over the index bytes and block bytes. */
function referenceHash(index: number, block: number): number {
    const bytes = [index & 0xff, (index >>> 8) & 0xff, block & 0xff, (block >>> 8) & 0xff];
    let hash = 2166136261;
    for (const byte of bytes) {
        hash = (hash ^ byte) >>> 0;
        hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
}

/** Independent LCG key stream, low 16 bits. */
function referenceStream(key: number, index: number): number {
    return ((Math.imul(key ^ (index + 1), 1664525) + 1013904223) >>> 0) % 65536;
}

function referenceEncode(message: string, key: number): {
    cipher: number[];
    hashes: number[];
    tail: number;
} {
    const blocks = Array.from(message, (ch) => ch.charCodeAt(0));
    const cipher = blocks.map((block, index) => (block ^ referenceStream(key, index)) & 0xffff);
    const hashes = cipher.map((block, index) => referenceHash(index, block));
    let tail = key >>> 0;
    for (const hash of hashes) tail = (tail ^ hash) >>> 0;
    return { cipher, hashes, tail };
}

function finalMeta(input: unknown): Record<string, unknown> {
    const frames = [...mod.run(input)];
    checkFrames(frames);
    return frames[frames.length - 1]!.meta as Record<string, unknown>;
}

describe("All-or-Nothing Transform", () => {
    it("matches an independent implementation of the package transform", () => {
        const message = "ALL OR NOTHING";
        const meta = finalMeta({ message, key: KEY });
        const expected = referenceEncode(message, KEY);
        expect(meta["cipher"]).toEqual(expected.cipher);
        expect(meta["hashes"]).toEqual(expected.hashes);
        expect(meta["tail"]).toBe(expected.tail);
        expect(meta["recoveredKey"]).toBe(KEY);
        expect(meta["recovered"]).toEqual(Array.from(message, (ch) => ch.charCodeAt(0)));
        expect(meta["recoveredText"]).toBe(message);
        expect(meta["intact"]).toBe(true);
    });

    it("garbles every recovered block when one ciphertext block changes", () => {
        const message = "TAMPER ME";
        const blocks = Array.from(message, (ch) => ch.charCodeAt(0));
        const meta = finalMeta({ message, key: KEY, corrupt: 2 });
        expect(meta["recoveredKey"]).not.toBe(KEY);
        expect(meta["intact"]).toBe(false);
        const recovered = meta["recovered"] as number[];
        expect(recovered).toHaveLength(blocks.length);
        expect(recovered.filter((code, index) => code === blocks[index]).length).toBeLessThan(blocks.length);
        expect(meta["recoveredText"]).not.toBe(message);
    });

    it("keeps the tail equal to the xor of the key and every block hash", () => {
        const meta = finalMeta({ message: "CHAIN", key: KEY });
        const hashes = meta["hashes"] as number[];
        let tail = KEY;
        for (const hash of hashes) tail = (tail ^ hash) >>> 0;
        expect(meta["tail"]).toBe(tail);
    });

    it("is deterministic across runs", () => {
        const first = finalMeta({ message: "REPEAT", key: KEY });
        const second = finalMeta({ message: "REPEAT", key: KEY });
        expect(first["cipher"]).toEqual(second["cipher"]);
        expect(first["tail"]).toBe(second["tail"]);
        expect(first["recoveredText"]).toBe(second["recoveredText"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(8);
        expect(generator.next().done).toBe(true);
    });
});
