/**
 * fsst-string-compression.test.ts - Independent decoder, greedy longest-match
 * check, table validity, ratio accounting, frame shape, line coverage,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./fsst-string-compression";
import type { VisualFrame } from "@/types";

interface Input {
    strings: string[];
    tableSize: number;
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent decoder: expand codes with the table, escape reads a literal. */
function decode(codes: number[], table: string[]): string {
    let text = "";
    let index = 0;
    while (index < codes.length) {
        const code = codes[index++] as number;
        if (code < table.length) text += table[code] as string;
        else text += String.fromCharCode(codes[index++] as number);
    }
    return text;
}

/** Independent greedy longest match against a finished table. */
function greedy(text: string, table: string[]): string[] {
    const tokens: string[] = [];
    let position = 0;
    while (position < text.length) {
        let match = "";
        for (const symbol of table) {
            if (symbol.length > match.length && text.startsWith(symbol, position)) match = symbol;
        }
        if (match.length === 0) match = text[position] as string;
        tokens.push(match);
        position += match.length;
    }
    return tokens;
}

describe("FSST String Compression", () => {
    const input = mod.defaultInput as Input;

    it("round-trips every string through the decoder", () => {
        const last = collect().at(-1)!;
        const table = last.meta["table"] as string[];
        const codes = last.meta["codes"] as number[][];
        expect(codes).toHaveLength(input.strings.length);
        input.strings.forEach((text, index) => {
            expect(decode(codes[index]!, table)).toBe(text);
        });
    });

    it("emits codes that match greedy longest match", () => {
        const last = collect().at(-1)!;
        const table = last.meta["table"] as string[];
        const codes = last.meta["codes"] as number[][];
        input.strings.forEach((text, index) => {
            const tokens = greedy(text, table);
            expect(tokens).toHaveLength(codes[index]!.length);
            expect(tokens.join("")).toBe(text);
        });
    });

    it("builds a table of distinct corpus symbols", () => {
        const last = collect().at(-1)!;
        const table = last.meta["table"] as string[];
        expect(new Set(table).size).toBe(table.length);
        const alphabet = new Set(input.strings.join("").split(""));
        for (const symbol of table) {
            for (const character of symbol) expect(alphabet.has(character)).toBe(true);
        }
        const escape = last.meta["escape"] as number;
        expect(escape).toBe(table.length);
    });

    it("accounts for the bits and compresses the repetitive default corpus", () => {
        const last = collect().at(-1)!;
        const originalBits = last.meta["originalBits"] as number;
        const encodedBits = last.meta["encodedBits"] as number;
        const ratio = last.meta["ratio"] as number;
        expect(originalBits).toBe(input.strings.join("").length * 8);
        expect(ratio).toBeCloseTo(encodedBits / originalBits, 5);
        expect(ratio).toBeLessThan(1);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const corpusLength = input.strings.join("").length;
        const capacity = frames[0]!.meta["capacity"] as number;
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(capacity + corpusLength);
            expect(
                frame.entities.every(
                    (entity) => entity.type === "cell" || entity.type === "character",
                ),
            ).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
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
