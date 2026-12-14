/**
 * gif-parsing.test.ts - Independent block-walk oracle, a no-color-table edge
 * case, frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./gif-parsing";
import type { VisualFrame } from "@/types";

interface OracleBlock {
    kind: string;
    offset: number;
    length: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[], coverPseudocode = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    if (coverPseudocode) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

/** Independent block walk written directly from the GIF89a layout. */
function oracle(bytes: number[]): { width: number; height: number; gctSize: number; blocks: OracleBlock[] } {
    const u16 = (at: number): number => ((bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8)) >>> 0;
    const blocks: OracleBlock[] = [{ kind: "header", offset: 0, length: 6 }];
    const width = u16(6);
    const height = u16(8);
    const packed = bytes[10] ?? 0;
    const gctSize = 1 << ((packed & 0x07) + 1);
    blocks.push({ kind: "logical-screen-descriptor", offset: 6, length: 7 });
    let i = 13;
    if ((packed & 0x80) !== 0) {
        blocks.push({ kind: "global-color-table", offset: i, length: 3 * gctSize });
        i += 3 * gctSize;
    }
    while (i < bytes.length) {
        const marker = bytes[i] ?? 0;
        if (marker === 0x3b) {
            blocks.push({ kind: "trailer", offset: i, length: 1 });
            break;
        }
        if (marker === 0x21) {
            const label = bytes[i + 1] ?? 0;
            let j = i + 2;
            for (;;) {
                const size = bytes[j] ?? 0;
                j += 1;
                if (size === 0) break;
                j += size;
            }
            blocks.push({ kind: label === 0xf9 ? "graphic-control-extension" : "extension", offset: i, length: j - i });
            i = j;
            continue;
        }
        if (marker === 0x2c) {
            const imagePacked = bytes[i + 9] ?? 0;
            let j = i + 10;
            if ((imagePacked & 0x80) !== 0) j += 3 * (1 << ((imagePacked & 0x07) + 1));
            blocks.push({ kind: "image-descriptor", offset: i, length: j - i });
            i = j;
            const dataStart = i;
            i += 1;
            for (;;) {
                const size = bytes[i] ?? 0;
                i += 1;
                if (size === 0) break;
                i += size;
            }
            blocks.push({ kind: "image-data", offset: dataStart, length: i - dataStart });
            continue;
        }
        break;
    }
    return { width, height, gctSize, blocks };
}

describe("GIF Parsing", () => {
    it("matches an independent block walk", () => {
        const input = mod.defaultInput as { bytes: number[] };
        const frames = collect(input);
        checkShape(frames);
        const meta = frames[frames.length - 1]?.meta;
        const expected = oracle(input.bytes);
        expect(meta?.["width"]).toBe(expected.width);
        expect(meta?.["height"]).toBe(expected.height);
        expect(meta?.["gctSize"]).toBe(expected.gctSize);
        const blocks = meta?.["blocks"] as unknown as OracleBlock[];
        expect(blocks.map(({ kind, offset, length }) => ({ kind, offset, length }))).toEqual(expected.blocks);
    });

    it("handles a screen with no global color table", () => {
        const bytes = [71, 73, 70, 56, 57, 97, 1, 0, 1, 0, 0x00, 0, 0, 0x3b];
        const frames = collect({ bytes });
        checkShape(frames, false);
        const meta = frames[frames.length - 1]?.meta;
        const expected = oracle(bytes);
        expect(meta?.["width"]).toBe(1);
        expect(meta?.["height"]).toBe(1);
        expect(meta?.["gctSize"]).toBe(2);
        const blocks = meta?.["blocks"] as unknown as OracleBlock[];
        expect(blocks.map(({ kind, offset, length }) => ({ kind, offset, length }))).toEqual(expected.blocks);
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
