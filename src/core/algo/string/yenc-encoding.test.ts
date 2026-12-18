/**
 * yenc-encoding.test.ts - Independent yEnc decoder, round-trip property,
 * frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./yenc-encoding";

/** Independent decoder: undo the 42 shift, honoring the escape marker. */
function oracleDecode(encoded: number[]): number[] {
    const out: number[] = [];
    let i = 0;
    while (i < encoded.length) {
        const byte = encoded[i++]!;
        if (byte === 0x3d) {
            out.push((encoded[i++]! - 64 - 42 + 256) % 256);
        } else {
            out.push((byte - 42 + 256) % 256);
        }
    }
    return out;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("yEnc encoding", () => {
    it("round-trips every byte value through an independent decoder", () => {
        const all = Array.from({ length: 256 }, (_, i) => i);
        for (const bytes of [all, [], [0, 10, 13, 19], [214, 224, 227, 61], [255, 0, 255]]) {
            const last = collect({ bytes }).at(-1)!;
            expect(oracleDecode(last.meta["encoded"] as number[])).toEqual(bytes);
            expect(last.meta["roundTrip"]).toBe(true);
        }
    });

    it("treats text input as UTF-8 bytes", () => {
        const text = "héllo ☃";
        const last = collect({ text }).at(-1)!;
        const bytes = [...new TextEncoder().encode(text)];
        expect(oracleDecode(last.meta["encoded"] as number[])).toEqual(bytes);
        expect(last.meta["roundTrip"]).toBe(true);
    });

    it("escapes the shifted escape byte, NUL, carriage return, and line feed", () => {
        const last = collect({ bytes: [19, 214, 224, 227] }).at(-1)!;
        expect(last.meta["encodedBytes"]).toBe(8);
        expect(last.meta["roundTrip"]).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
