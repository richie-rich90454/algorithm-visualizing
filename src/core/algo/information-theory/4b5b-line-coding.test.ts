/**
 * 4b5b-line-coding.test.ts - Independent table oracle, transition property,
 * invalid-code detection, frame shape, pseudocode coverage, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { decode4b5b } from "./4b5b-line-coding";

const CODES = [
    "11110",
    "01001",
    "10100",
    "10101",
    "01010",
    "01011",
    "01110",
    "01111",
    "10010",
    "10011",
    "10110",
    "10111",
    "11010",
    "11011",
    "11100",
    "11101",
];

/** Independent decoder using a fresh copy of the published table. */
function oracleDecode(bits: string): { bytes: number[]; invalid: number } {
    const nibbles: number[] = [];
    let invalid = 0;
    for (let i = 0; i + 5 <= bits.length; i += 5) {
        const index = CODES.indexOf(bits.slice(i, i + 5));
        if (index < 0) invalid += 1;
        nibbles.push(Math.max(index, 0));
    }
    const bytes: number[] = [];
    for (let i = 0; i + 1 < nibbles.length; i += 2)
        bytes.push((nibbles[i]! << 4) | nibbles[i + 1]!);
    return { bytes, invalid };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("4B/5B line coding", () => {
    it("round-trips every byte value through an independent decoder", () => {
        const all = Array.from({ length: 256 }, (_, i) => i);
        const last = collect({ bytes: all }).at(-1)!;
        const bits = String(last.meta["bits"]);
        expect(oracleDecode(bits).bytes).toEqual(all);
        expect(oracleDecode(bits).invalid).toBe(0);
        expect(last.meta["roundTrip"]).toBe(true);
    });

    it("keeps at least two ones per code and at most three zeros in a row", () => {
        for (const code of CODES) {
            expect([...code].filter((b) => b === "1").length).toBeGreaterThanOrEqual(2);
        }
        const bits = String(
            collect({ bytes: Array.from({ length: 256 }, (_, i) => i) }).at(-1)!.meta["bits"],
        );
        expect(Math.max(...bits.split("1").map((run) => run.length))).toBeLessThanOrEqual(3);
    });

    it("reports invalid five-bit groups", () => {
        const frames = collect({ bytes: [0x00] });
        expect(frames.at(-1)!.meta["invalid"]).toBe(0);
        const decoded = decode4b5b("00000");
        expect(decoded.invalid).toBe(1);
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
