/**
 * abba-baba.test.ts - Independent pattern-counting oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./abba-baba-test";

interface Input {
    taxa: { p1: string; p2: string; p3: string; out: string };
    sequences: Record<string, string>;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: classify by shared alleles, not by the outgroup. */
function oracle(input: Input): { abba: number; baba: number; d: number } {
    const order = [input.taxa.p1, input.taxa.p2, input.taxa.p3, input.taxa.out];
    const seqs = order.map((taxon) => input.sequences[taxon] ?? "");
    const length = Math.min(...seqs.map((s) => s.length));
    let abba = 0;
    let baba = 0;
    for (let i = 0; i < length; i += 1) {
        const [a, b, c, d] = seqs.map((s) => s[i]);
        if (new Set([a, b, c, d]).size !== 2) continue;
        if (a === d && b === c && b !== d) abba += 1;
        else if (b === d && a === c && a !== d) baba += 1;
    }
    const total = abba + baba;
    return { abba, baba, d: total === 0 ? 0 : (abba - baba) / total };
}

describe("AbbaBabaTest", () => {
    it("matches the independent pattern oracle", () => {
        const input = mod.defaultInput as Input;
        const expected = oracle(input);
        const last = collect(input).at(-1);
        expect(last?.meta["abba"]).toBe(expected.abba);
        expect(last?.meta["baba"]).toBe(expected.baba);
        expect(last?.meta["d"]).toBe(Number(expected.d.toFixed(6)));
        expect(expected).toEqual({ abba: 3, baba: 1, d: 0.5 });
    });

    it("reports D = 0 when the patterns are balanced", () => {
        const input: Input = {
            taxa: { p1: "W", p2: "X", p3: "Y", out: "Z" },
            sequences: { W: "AB", X: "BA", Y: "BB", Z: "AA" },
        };
        expect(collect(input).at(-1)?.meta["d"]).toBe(oracle(input).d);
        expect(oracle(input).d).toBe(0);
    });

    it("negates D when P1 and P2 are swapped", () => {
        const input = mod.defaultInput as Input;
        const swapped: Input = {
            taxa: { ...input.taxa, p1: input.taxa.p2, p2: input.taxa.p1 },
            sequences: input.sequences,
        };
        const a = collect(input).at(-1)?.meta["d"] as number;
        const b = collect(swapped).at(-1)?.meta["d"] as number;
        expect(b).toBeCloseTo(-a, 6);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(Number(entity.metadata["row"])).toBeLessThan(4);
                expect(Number(entity.metadata["col"])).toBeLessThan(6);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(200);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
