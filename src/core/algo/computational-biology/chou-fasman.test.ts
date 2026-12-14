/**
 * chou-fasman.test.ts - Independent window-average oracle with its own table,
 * assignment rule check, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./chou-fasman";
import type { VisualFrame } from "@/types";

interface Prop {
    a: number;
    b: number;
    t: number;
}

const TABLE: Record<string, Prop> = {
    A: { a: 1.42, b: 0.83, t: 0.66 },
    C: { a: 0.7, b: 1.19, t: 1.19 },
    D: { a: 1.01, b: 0.54, t: 1.46 },
    E: { a: 1.51, b: 0.37, t: 0.74 },
    F: { a: 1.13, b: 1.38, t: 0.6 },
    G: { a: 0.57, b: 0.75, t: 1.56 },
    H: { a: 1.0, b: 0.87, t: 0.95 },
    I: { a: 1.08, b: 1.6, t: 0.47 },
    K: { a: 1.16, b: 0.74, t: 1.01 },
    L: { a: 1.21, b: 1.3, t: 0.59 },
    M: { a: 1.45, b: 1.05, t: 0.6 },
    N: { a: 0.67, b: 0.89, t: 1.56 },
    P: { a: 0.57, b: 0.55, t: 1.52 },
    Q: { a: 1.11, b: 1.1, t: 0.98 },
    R: { a: 0.98, b: 0.93, t: 0.95 },
    S: { a: 0.77, b: 0.75, t: 1.43 },
    T: { a: 0.83, b: 1.19, t: 0.96 },
    V: { a: 1.06, b: 1.7, t: 0.5 },
    W: { a: 1.08, b: 1.37, t: 0.96 },
    Y: { a: 0.69, b: 1.47, t: 1.14 },
};

const get = (r: string): Prop => TABLE[r] ?? { a: 1, b: 1, t: 1 };

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent: slice the window, reduce it, then decide. */
function oracle(sequence: string): { h: number[]; e: number[]; t: number[]; structure: string } {
    const residues = [...sequence];
    const n = residues.length;
    const mean = (values: number[], i: number, width: number): number => {
        const w = Math.min(width, n);
        const start = Math.max(0, Math.min(n - w, i - Math.floor(w / 2)));
        const slice = values.slice(start, start + w);
        return slice.reduce((sum, value) => sum + value, 0) / w;
    };
    const alpha = residues.map((r) => get(r).a);
    const beta = residues.map((r) => get(r).b);
    const turn = residues.map((r) => get(r).t);
    const h = residues.map((_, i) => mean(alpha, i, 6));
    const e = residues.map((_, i) => mean(beta, i, 5));
    const t = residues.map((_, i) => mean(turn, i, 4));
    const structure = residues
        .map((_, i) => {
            const best = Math.max(h[i]!, e[i]!, t[i]!);
            if (best < 1) return "C";
            if (h[i]! >= best - 1e-12) return "H";
            if (e[i]! >= best - 1e-12) return "E";
            return "T";
        })
        .join("");
    return { h, e, t, structure };
}

describe("Chou-Fasman", () => {
    const sequence = (mod.defaultInput as { sequence: string }).sequence;

    it("matches the independent window means and assignment", () => {
        const expected = oracle(sequence);
        const last = collect().at(-1)!;
        expect(last.meta["structure"]).toBe(expected.structure);
        expect(last.meta["finalStructure"]).toBe(expected.structure);
        (last.meta["h"] as number[]).forEach((value, i) => expect(value).toBeCloseTo(expected.h[i]!, 5));
        (last.meta["e"] as number[]).forEach((value, i) => expect(value).toBeCloseTo(expected.e[i]!, 5));
        (last.meta["t"] as number[]).forEach((value, i) => expect(value).toBeCloseTo(expected.t[i]!, 5));
    });

    it("assigns exactly one letter per residue", () => {
        const last = collect().at(-1)!;
        expect((last.meta["finalStructure"] as string).length).toBe(sequence.length);
        expect(last.meta["finalStructure"]).toMatch(/^[HETC]+$/);
    });

    it("never assigns a structure when every mean is below one", () => {
        const frames = collect();
        const last = frames.at(-1)!;
        const h = last.meta["h"] as Array<number | null>;
        const e = last.meta["e"] as Array<number | null>;
        const t = last.meta["t"] as Array<number | null>;
        const structure = last.meta["structure"] as string;
        expect(structure.length).toBe(sequence.length);
        for (let i = 0; i < structure.length; i += 1) {
            const letter = structure[i];
            if (letter !== "C") {
                const best = Math.max(h[i] ?? 0, e[i] ?? 0, t[i] ?? 0);
                expect(best).toBeGreaterThanOrEqual(1 - 1e-12);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(sequence.length);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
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
