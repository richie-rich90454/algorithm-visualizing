/**
 * smaz-compression.test.ts - Independent decoder, round-trip property,
 * compression benefit, frame shape, pseudocode coverage, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { SMAZ_DICTIONARY } from "./smaz-compression";

/** Independent decoder written against the stream format, not the module. */
function oracleDecode(codes: number[]): number[] {
    const out: number[] = [];
    let i = 0;
    while (i < codes.length) {
        const code = codes[i++]!;
        if (code === 255) {
            const length = codes[i++]!;
            for (let k = 0; k < length; k += 1) out.push(codes[i++]!);
        } else {
            const entry = SMAZ_DICTIONARY[code - 1]!;
            for (const ch of entry) out.push(ch.charCodeAt(0));
        }
    }
    return out;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("smaz small-string compression", () => {
    it("round-trips through an independent decoder", () => {
        const inputs: Array<{ text?: string; bytes?: number[] }> = [
            { text: "" },
            { text: "a" },
            { text: "the quick brown fox jumps over the lazy dog!" },
            { text: "compression of the information" },
            { text: "xyzzy plugh" },
            { bytes: [0, 1, 2, 3, 250, 251, 252, 253, 254, 255] },
            { bytes: Array.from({ length: 300 }, (_, i) => i % 256) },
        ];
        for (const input of inputs) {
            const last = collect(input).at(-1)!;
            const original =
                input.bytes ?? [...(input.text ?? "")].map((c) => c.charCodeAt(0) & 0xff);
            expect(oracleDecode(last.meta["codes"] as number[])).toEqual(original);
            expect(last.meta["roundTrip"]).toBe(true);
        }
    });

    it("compresses common English below the input size", () => {
        const last = collect({ text: "the quick brown fox jumps over the lazy dog!" }).at(-1)!;
        expect(Number(last.meta["encodedBytes"])).toBeLessThan(Number(last.meta["inputBytes"]));
        expect(Number(last.meta["ratio"])).toBeLessThan(1);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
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
