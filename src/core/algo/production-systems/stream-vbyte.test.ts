/**
 * stream-vbyte.test.ts - Independent decoder, control-byte packing, round-trip
 * property, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./stream-vbyte";

/** Independent decoder: lengths come only from the control bytes. */
function oracleDecode(controls: number[], data: number[], count: number): number[] {
    const out: number[] = [];
    let pos = 0;
    for (let i = 0; i < count; i += 1) {
        const field = ((controls[i >> 2] ?? 0) >> (2 * (i & 3))) & 3;
        let value = 0;
        for (let b = 0; b <= field; b += 1) {
            value += (data[pos++] ?? 0) * 2 ** (8 * b);
        }
        out.push(value >>> 0);
    }
    return out;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Stream VByte", () => {
    it("round-trips many integer arrays through an independent decoder", () => {
        const cases = [
            [],
            [0],
            [1, 300],
            [255, 256, 65535, 65536],
            [0xffffffff],
            [0, 1, 127, 128, 300, 16384, 70000, 4294967295],
            [5, 4, 3, 2, 1, 0, 0xffffff, 0x1000000, 42],
        ];
        for (const values of cases) {
            const last = collect({ values }).at(-1)!;
            const controls = last.meta["controls"] as number[];
            const data = last.meta["data"] as number[];
            expect(oracleDecode(controls, data, values.length)).toEqual(values);
            expect(last.meta["roundTrip"]).toBe(true);
        }
    });

    it("packs one control byte per group of four", () => {
        const last = collect({ values: [1, 300] }).at(-1)!;
        expect(last.meta["controls"]).toEqual([4]);
        expect(last.meta["data"]).toEqual([1, 44, 1]);
        const eight = collect({ values: [0, 0, 0, 0, 0, 0, 0, 0] }).at(-1)!;
        expect((eight.meta["controls"] as number[]).length).toBe(2);
        expect((eight.meta["data"] as number[]).length).toBe(8);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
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
