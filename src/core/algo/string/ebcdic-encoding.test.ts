/**
 * ebcdic-encoding.test.ts – Known CP037 bytes, round trip, substitution, shape.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import ebcdic from "./ebcdic-encoding";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function finalMeta(text: string): VisualFrame["meta"] {
    const frames = collect(ebcdic.run({ text }));
    return frames[frames.length - 1]?.meta ?? {};
}

describe("EBCDIC Encoding", () => {
    it("matches well-known CP037 byte values", () => {
        expect(finalMeta("A")["bytes"]).toEqual([0xc1]);
        expect(finalMeta("0")["bytes"]).toEqual([0xf0]);
        expect(finalMeta(" ")["bytes"]).toEqual([0x40]);
        expect(finalMeta("a")["bytes"]).toEqual([0x81]);
        expect(finalMeta("!")["bytes"]).toEqual([0x5a]);
        expect(finalMeta("?")["bytes"]).toEqual([0x6f]);
    });

    for (const text of ["", "Hello, EBCDIC!", "A0 ", "abcXYZ123", "¢£¬"]) {
        it(`round-trips ${JSON.stringify(text)}`, () => {
            const meta = finalMeta(text);
            expect(meta["decoded"]).toBe(text);
            expect((meta["bytes"] as number[]).length).toBe(text.length);
        });
    }

    it("substitutes unsupported characters with the question-mark byte", () => {
        const meta = finalMeta("€");
        expect(meta["bytes"]).toEqual([0x6f]);
        expect(meta["decoded"]).toBe("?");
    });

    it("keeps frames well shaped and references every pseudocode line", () => {
        const frames = collect(ebcdic.run(ebcdic.defaultInput));
        const lineCount = ebcdic.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const generator = ebcdic.run(ebcdic.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(collect(ebcdic.run(ebcdic.defaultInput)))).toBe(
            JSON.stringify(collect(ebcdic.run(ebcdic.defaultInput))),
        );
    });
});
