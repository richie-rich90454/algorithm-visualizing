/**
 * openpgp-packet-parsing.test.ts - Independent header oracle, old and new
 * formats, frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./openpgp-packet-parsing";
import type { VisualFrame } from "@/types";

interface OraclePacket {
    tag: number;
    offset: number;
    length: number;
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

/** Independent RFC 4880 header walk written from the specification. */
function oracle(bytes: number[]): OraclePacket[] {
    const packets: OraclePacket[] = [];
    let i = 0;
    while (i < bytes.length) {
        const header = bytes[i] as number;
        if ((header & 0x80) === 0) break;
        const start = i;
        let tag: number;
        let length = 0;
        if (header & 0x40) {
            tag = header & 0x3f;
            i += 1;
            const first = bytes[i] as number;
            if (first < 192) {
                length = first;
                i += 1;
            } else if (first < 224) {
                length = ((first - 192) << 8) + (bytes[i + 1] as number) + 192;
                i += 2;
            } else if (first === 255) {
                length =
                    ((bytes[i + 1] as number) << 24) |
                    ((bytes[i + 2] as number) << 16) |
                    ((bytes[i + 3] as number) << 8) |
                    (bytes[i + 4] as number);
                i += 5;
            } else {
                for (;;) {
                    const chunk = bytes[i] as number;
                    i += 1;
                    if (chunk < 192) {
                        length += chunk;
                        break;
                    }
                    if (chunk < 224) {
                        length += ((chunk - 192) << 8) + (bytes[i] as number) + 192;
                        i += 1;
                        break;
                    }
                    if (chunk === 255) {
                        length +=
                            ((bytes[i] as number) << 24) |
                            ((bytes[i + 1] as number) << 16) |
                            ((bytes[i + 2] as number) << 8) |
                            (bytes[i + 3] as number);
                        i += 4;
                        break;
                    }
                    length += 1 << (chunk & 0x1f);
                }
            }
        } else {
            tag = (header >> 2) & 0x0f;
            const lengthType = header & 0x03;
            i += 1;
            if (lengthType === 0) {
                length = bytes[i] as number;
                i += 1;
            } else if (lengthType === 1) {
                length = ((bytes[i] as number) << 8) | (bytes[i + 1] as number);
                i += 2;
            } else if (lengthType === 2) {
                length =
                    ((bytes[i] as number) << 24) |
                    ((bytes[i + 1] as number) << 16) |
                    ((bytes[i + 2] as number) << 8) |
                    (bytes[i + 3] as number);
                i += 4;
            } else {
                length = bytes.length - i;
            }
        }
        const available = Math.min(length, bytes.length - i);
        packets.push({ tag, offset: start, length: available });
        i += available;
    }
    return packets;
}

describe("OpenPGP Packet Parsing", () => {
    it("matches an independent header walk", () => {
        const input = mod.defaultInput as { bytes: number[] };
        const frames = collect(input);
        checkShape(frames, input.bytes.length);
        const packets = frames[frames.length - 1]?.meta["packets"] as unknown as OraclePacket[];
        expect(packets.map(({ tag, offset, length }) => ({ tag, offset, length }))).toEqual(oracle(input.bytes));
    });

    it("handles an old-format indeterminate length", () => {
        const bytes = [0xcb, 2, 1, 2, 0x8b, 7, 8, 9, 10];
        const frames = collect({ bytes });
        checkShape(frames, bytes.length);
        const packets = frames[frames.length - 1]?.meta["packets"] as unknown as OraclePacket[];
        expect(packets.map(({ tag, offset, length }) => ({ tag, offset, length }))).toEqual(oracle(bytes));
        expect(packets[1]?.length).toBe(4);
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
