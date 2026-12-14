/**
 * hdb3-line-coding.test.ts - Independent violation-based decoder, known
 * vectors, zero-run and balance properties, frame shape, coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { encodeHdb3 } from "./hdb3-line-coding";

/** Independent decoder: locate alternation violations, then drop the groups. */
function oracleDecode(symbols: string[]): string {
    const sign = symbols.map((s) => (s === "+" ? 1 : s === "-" ? -1 : 0));
    const isV = symbols.map(() => false);
    let previous = 0;
    for (let i = 0; i < sign.length; i += 1) {
        if (sign[i] !== 0) {
            if (previous !== 0 && sign[i] === previous) isV[i] = true;
            previous = sign[i] as number;
        }
    }
    const groupEnd = new Map<number, number>();
    for (let i = 3; i < sign.length; i += 1) if (isV[i]) groupEnd.set(i - 3, i);
    let out = "";
    for (let i = 0; i < symbols.length; ) {
        if (groupEnd.has(i)) {
            out += "0000";
            i = groupEnd.get(i)! + 1;
        } else {
            out += sign[i] !== 0 ? "1" : "0";
            i += 1;
        }
    }
    return out;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("HDB3 line coding", () => {
    const cases = [
        "",
        "0",
        "1",
        "1111",
        "0000",
        "00000000",
        "100001",
        "110000",
        "1000010000110000",
        "1010101010101010",
        "111110000011111000001",
    ];

    it("round-trips through the independent decoder", () => {
        for (const bits of cases) {
            const { symbols } = encodeHdb3(bits);
            expect(symbols).toHaveLength(bits.length);
            expect(oracleDecode(symbols)).toBe(bits);
        }
    });

    it("matches the textbook patterns", () => {
        expect(encodeHdb3("100001").symbols.join("")).toBe("+000+-");
        expect(encodeHdb3("110000").symbols.join("")).toBe("+-+00+");
        expect(encodeHdb3("1111").symbols.join("")).toBe("+-+-");
    });

    it("never leaves four consecutive zero symbols and keeps the balance bounded", () => {
        for (const bits of cases) {
            const { symbols, finalBalance } = encodeHdb3(bits);
            expect(symbols.join("")).not.toContain("0000");
            expect(Math.abs(finalBalance)).toBeLessThanOrEqual(2);
            let sum = 0;
            for (const symbol of symbols) {
                sum += symbol === "+" ? 1 : symbol === "-" ? -1 : 0;
                expect(Math.abs(sum)).toBeLessThanOrEqual(2);
            }
        }
    });

    it("reports the symbol stream in the final frame", () => {
        for (const bits of cases) {
            const last = collect({ bits }).at(-1)!;
            expect(last.meta["symbols"]).toEqual(encodeHdb3(bits).symbols);
            expect(last.meta["balance"]).toBe(encodeHdb3(bits).finalBalance);
        }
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
