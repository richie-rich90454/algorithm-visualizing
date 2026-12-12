/**
 * dns-name-wire-parsing.test.ts – Oracle and invariants for DNS name parsing.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import dns from "./dns-name-wire-parsing";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/** Independent recursive decoder used as the oracle. */
function readName(bytes: number[], pos: number, seen = new Set<number>()): string[] {
    if (pos < 0 || pos >= bytes.length || seen.has(pos)) return [];
    seen.add(pos);
    const lengthByte = bytes[pos] ?? 0;
    if (lengthByte === 0) return [];
    if ((lengthByte & 0xc0) === 0xc0) {
        const pointer = ((lengthByte & 0x3f) << 8) | (bytes[pos + 1] ?? 0);
        return readName(bytes, pointer, seen);
    }
    const length = lengthByte & 0x3f;
    const label = bytes
        .slice(pos + 1, pos + 1 + length)
        .map((value) => String.fromCharCode(value))
        .join("");
    return [label, ...readName(bytes, pos + 1 + length, seen)];
}

function decoded(frames: VisualFrame[]): string {
    return String(frames[frames.length - 1]?.meta["decoded"] ?? "");
}

describe("DNSNameWireParsing", () => {
    it("matches the independent recursive decoder", () => {
        const cases: Array<{ bytes: number[]; offset: number }> = [
            { bytes: [3, 119, 119, 119, 0], offset: 0 },
            { bytes: [0], offset: 0 },
            { bytes: [1, 97, 0, 0xc0, 0x00], offset: 3 },
            { bytes: [1, 97, 0, 0xc0, 0x00, 0xc0, 0x03], offset: 6 },
            { bytes: [3, 119, 119], offset: 0 },
            { bytes: [], offset: 0 },
            { bytes: [2, 104, 105, 2, 111, 107, 0], offset: 0 },
        ];
        for (const { bytes, offset } of cases) {
            const frames = collect(dns.run({ bytes, offset }));
            expect(decoded(frames)).toBe(readName(bytes, offset).join("."));
        }
    });

    it("resolves the compressed default message", () => {
        expect(decoded(collect(dns.run(dns.defaultInput)))).toBe("www.example.com");
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(dns.run(dns.defaultInput));
        const lineCount = dns.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("never throws on malformed messages", () => {
        for (const bytes of [[0x80, 1, 2], [0xc0], [0xff], [3]]) {
            const frames = collect(dns.run({ bytes, offset: 0 }));
            expect(frames.length).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        const first = collect(dns.run(dns.defaultInput));
        const second = collect(dns.run(dns.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
