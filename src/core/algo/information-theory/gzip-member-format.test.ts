/**
 * gzip-member-format.test.ts - Independent DataView oracle, optional fields,
 * frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./gzip-member-format";
import type { VisualFrame } from "@/types";

interface Fields {
    id1: number;
    id2: number;
    method: number;
    flags: number;
    mtime: number;
    xfl: number;
    os: number;
    headerLength: number;
    compressedLength: number;
    crc32: number;
    isize: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[], byteCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(byteCount);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent oracle using DataView with explicit little-endian reads. */
function oracle(bytes: number[]): Fields {
    const view = new DataView(new Uint8Array(bytes).buffer);
    const id1 = view.getUint8(0);
    const id2 = view.getUint8(1);
    const method = view.getUint8(2);
    const flags = view.getUint8(3);
    const mtime = view.getUint32(4, true);
    const xfl = view.getUint8(8);
    const os = view.getUint8(9);
    let cursor = 10;
    if ((flags & 0x04) !== 0) {
        const length = view.getUint16(cursor, true);
        cursor += 2 + length;
    }
    if ((flags & 0x08) !== 0) {
        while (bytes[cursor] !== 0) cursor += 1;
        cursor += 1;
    }
    if ((flags & 0x10) !== 0) {
        while (bytes[cursor] !== 0) cursor += 1;
        cursor += 1;
    }
    if ((flags & 0x02) !== 0) cursor += 2;
    const trailer = bytes.length - 8;
    return {
        id1,
        id2,
        method,
        flags,
        mtime,
        xfl,
        os,
        headerLength: cursor,
        compressedLength: trailer - cursor,
        crc32: view.getUint32(trailer, true),
        isize: view.getUint32(trailer + 4, true),
    };
}

function fieldsOf(frames: VisualFrame[]): Fields {
    const meta = frames[frames.length - 1]?.meta;
    return {
        id1: Number(meta?.["id1"] ?? -1),
        id2: Number(meta?.["id2"] ?? -1),
        method: Number(meta?.["method"] ?? -1),
        flags: Number(meta?.["flags"] ?? -1),
        mtime: Number(meta?.["mtime"] ?? -1),
        xfl: Number(meta?.["xfl"] ?? -1),
        os: Number(meta?.["os"] ?? -1),
        headerLength: Number(meta?.["headerLength"] ?? -1),
        compressedLength: Number(meta?.["compressedLength"] ?? -1),
        crc32: Number(meta?.["crc32"] ?? -1),
        isize: Number(meta?.["isize"] ?? -1),
    };
}

describe("gzip Member Format", () => {
    it("matches an independent DataView oracle", () => {
        const input = mod.defaultInput as { bytes: number[] };
        const frames = collect(input);
        checkShape(frames, input.bytes.length);
        expect(fieldsOf(frames)).toEqual(oracle(input.bytes));
        expect(fieldsOf(frames).headerLength).toBe(20);
    });

    it("skips an extra field and a header checksum", () => {
        const bytes = [
            0x1f, 0x8b, 0x08, 0x06,
            0, 0, 0, 0, 0, 0xff,
            2, 0, 0xaa, 0xbb,
            0, 0,
            0x03, 0x00,
            0, 0, 0, 0,
            0, 0, 0, 0,
        ];
        const frames = collect({ bytes });
        checkShape(frames, bytes.length);
        expect(fieldsOf(frames)).toEqual(oracle(bytes));
        expect(fieldsOf(frames).compressedLength).toBe(2);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
