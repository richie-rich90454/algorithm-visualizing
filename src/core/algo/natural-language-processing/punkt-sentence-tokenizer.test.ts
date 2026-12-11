/**
 * punkt-sentence-tokenizer.test.ts - Span partition, boundary oracle, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./punkt-sentence-tokenizer";
import type { VisualFrame } from "@/types";

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("PunktSentenceTokenizer", () => {
    const input = mod.defaultInput as { text: string; abbreviations: string[] };
    const text = input.text;

    it("partitions the text into sentence spans that rebuild the input", () => {
        const boundaries = framesOf(input).at(-1)!.meta["boundaries"] as number[];
        let previous = 0;
        let joined = "";
        for (const boundary of boundaries) {
            joined += text.slice(previous, boundary);
            previous = boundary;
        }
        joined += text.slice(previous);
        expect(joined).toBe(text);
    });

    it("computes the expected boundary offsets for the default text", () => {
        const boundaries = framesOf(input).at(-1)!.meta["boundaries"] as number[];
        expect(boundaries).toEqual([
            text.indexOf("lab.") + 4,
            text.indexOf("it.") + 3,
            text.length,
        ]);
    });

    it("never breaks after an abbreviation or before a lowercase token", () => {
        const boundaries = framesOf(input).at(-1)!.meta["boundaries"] as number[];
        expect(boundaries).not.toContain(text.indexOf("Dr.") + 3);
        expect(boundaries).not.toContain(text.indexOf("locked.") + 7);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = framesOf(input);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBe(text.length);
            expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(input)).toEqual(framesOf(input));
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(framesOf(input).length);
        expect(generator.next().done).toBe(true);
    });
});
