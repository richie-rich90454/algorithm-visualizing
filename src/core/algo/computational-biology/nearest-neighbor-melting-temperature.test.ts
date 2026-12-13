/**
 * nearest-neighbor-melting-temperature.test.ts - Fully expanded stack table
 * oracle, GC ordering, salt monotonicity, frame shape, line coverage,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./nearest-neighbor-melting-temperature";
import type { VisualFrame } from "@/types";

interface Input {
    sequence: string;
    concentration: number;
    salt: number;
}

const COMPLEMENT: Record<string, string> = { A: "T", T: "A", C: "G", G: "C" };
const rc = (pair: string): string => `${COMPLEMENT[pair[1]!]}${COMPLEMENT[pair[0]!]}`;

const BASE: Array<[string, number, number]> = [
    ["AA", -7.9, -22.2],
    ["AT", -7.2, -20.4],
    ["TA", -7.2, -21.3],
    ["CA", -8.5, -22.7],
    ["GT", -8.5, -22.7],
    ["CT", -7.8, -21.0],
    ["GA", -7.8, -21.0],
    ["CG", -10.6, -27.2],
    ["GC", -10.6, -27.2],
    ["GG", -8.0, -19.9],
];

/** Independent oracle: expand every stack and its reverse complement up front. */
const TABLE: Record<string, [number, number]> = {};
for (const [pair, h, s] of BASE) {
    TABLE[pair] = [h, s];
    TABLE[rc(pair)] = [h, s];
}

function oracle({ sequence, concentration, salt }: Input): { dH: number; dS: number; tmC: number } {
    const n = sequence.length;
    const end = (base: string): [number, number] =>
        base === "G" || base === "C" ? [0.1, -2.8] : [2.3, 4.1];
    let dH = 0;
    let dS = 0;
    for (const base of [sequence[0]!, sequence[n - 1]!]) {
        const [h, s] = end(base);
        dH += h;
        dS += s;
    }
    for (let i = 0; i + 1 < n; i += 1) {
        const [h, s] = TABLE[sequence.slice(i, i + 2)]!;
        dH += h;
        dS += s;
    }
    dS += 0.368 * (n - 1) * Math.log(salt);
    const tmC = (1000 * dH) / (dS + 1.987 * Math.log(concentration / 4)) - 273.15;
    return { dH, dS, tmC };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    const lines = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(3);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(input.sequence.length);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
}

describe("Nearest-Neighbor Melting Temperature", () => {
    const input = mod.defaultInput as Input;

    it("matches the expanded nearest-neighbor oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["dH"] as number).toBeCloseTo(expected.dH, 5);
        expect(last.meta["dS"] as number).toBeCloseTo(expected.dS, 5);
        expect(last.meta["tmC"] as number).toBeCloseTo(expected.tmC, 5);
    });

    it("matches the oracle on other sequences and concentrations", () => {
        for (const testCase of [
            { sequence: "GGGCCCTTTAAA", concentration: 1e-6, salt: 0.1 },
            { sequence: "ATATATATAT", concentration: 2.5e-7, salt: 0.05 },
        ]) {
            const expected = oracle(testCase);
            const last = collect(testCase).at(-1)!;
            expect(last.meta["dH"] as number).toBeCloseTo(expected.dH, 5);
            expect(last.meta["dS"] as number).toBeCloseTo(expected.dS, 5);
            expect(last.meta["tmC"] as number).toBeCloseTo(expected.tmC, 5);
        }
    });

    it("melts GC-rich duplexes above AT-rich ones", () => {
        const gc = collect({ ...input, sequence: "GCGCGCGCGCGCGCG" }).at(-1)!;
        const at = collect({ ...input, sequence: "ATATATATATATATA" }).at(-1)!;
        expect(gc.meta["tmC"] as number).toBeGreaterThan(at.meta["tmC"] as number);
    });

    it("raises Tm with salt and with strand concentration", () => {
        const lowSalt = collect({ ...input, salt: 0.05 }).at(-1)!;
        const highSalt = collect({ ...input, salt: 0.5 }).at(-1)!;
        expect(highSalt.meta["tmC"] as number).toBeGreaterThan(lowSalt.meta["tmC"] as number);
        const dilute = collect({ ...input, concentration: 1e-7 }).at(-1)!;
        const dense = collect({ ...input, concentration: 1e-5 }).at(-1)!;
        expect(dense.meta["tmC"] as number).toBeGreaterThan(dilute.meta["tmC"] as number);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), input);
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
