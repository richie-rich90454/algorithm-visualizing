/**
 * phylo-hmm.test.ts - Brute-force path enumeration with an independent tree
 * likelihood, frame shape, full pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./phylo-hmm";

interface Model {
    sequences: string[];
    parent: number[];
    branch: number[];
    states: string[];
    start: number[];
    transition: number[][];
    rate: number[];
    alphabet: string[];
    mutation: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function substitution(a: number, b: number, t: number, k: number, mutation: number): number {
    if (t <= 0) {
        return a === b ? 1 : 0;
    }
    const same = 1 / k + (1 - 1 / k) * Math.exp((-mutation * t * k) / (k - 1));
    return a === b ? same : (1 - same) / (k - 1);
}

/** Independent tree likelihood: sum over all ancestral assignments. */
function columnLikelihood(model: Model, column: number, scale: number): number {
    const { sequences, parent, branch, alphabet, mutation } = model;
    const k = alphabet.length;
    const children: number[][] = parent.map(() => []);
    parent.forEach((p, node) => {
        if (p >= 0) {
            children[p]?.push(node);
        }
    });
    const internal = parent.map((_, node) => node).filter((node) => (children[node] ?? []).length > 0);
    const assign = new Map<number, number>();
    let total = 0;
    const rec = (index: number): void => {
        if (index === internal.length) {
            let probability = 1 / k;
            for (let node = 0; node < parent.length; node += 1) {
                const p = parent[node];
                if (p === undefined || p < 0) {
                    continue;
                }
                const t = (branch[node] ?? 0) * scale;
                if ((children[node] ?? []).length === 0) {
                    const observed = alphabet.indexOf(sequences[node]?.[column] ?? "");
                    probability *= observed < 0 ? 0 : substitution(assign.get(p) ?? 0, observed, t, k, mutation);
                } else {
                    probability *= substitution(assign.get(p) ?? 0, assign.get(node) ?? 0, t, k, mutation);
                }
            }
            total += probability;
            return;
        }
        const node = internal[index] as number;
        for (let base = 0; base < k; base += 1) {
            assign.set(node, base);
            rec(index + 1);
        }
    };
    rec(0);
    return total;
}

/** Independent oracle: sum over every hidden state path. */
function brute(model: Model): number {
    const columns = Math.min(...model.sequences.map((s) => s.length));
    if (columns === 0) {
        return 1;
    }
    const states = model.states.length;
    const path: number[] = [];
    let total = 0;
    const rec = (column: number): void => {
        if (column === columns) {
            let probability = model.start[path[0] as number] ?? 0;
            for (let c = 1; c < columns; c += 1) {
                probability *= model.transition[path[c - 1] as number]?.[path[c] as number] ?? 0;
            }
            for (let c = 0; c < columns; c += 1) {
                probability *= columnLikelihood(model, c, model.rate[path[c] as number] ?? 1);
            }
            total += probability;
            return;
        }
        for (let s = 0; s < states; s += 1) {
            path[column] = s;
            rec(column + 1);
        }
    };
    rec(0);
    return total;
}

function answer(input: unknown): number {
    const frames = collect(input);
    return Number(frames[frames.length - 1]?.meta["likelihood"]);
}

describe("PhyloHmm", () => {
    const models: Model[] = [
        mod.defaultInput as Model,
        {
            sequences: ["AC", "AG", "AT"],
            parent: [3, 3, 3, -1],
            branch: [0.2, 0.1, 0.3, 0],
            states: ["one", "two"],
            start: [0.6, 0.4],
            transition: [
                [0.7, 0.3],
                [0.4, 0.6],
            ],
            rate: [1, 2],
            alphabet: ["A", "C", "G", "T"],
            mutation: 1,
        },
        {
            sequences: ["A", "C"],
            parent: [2, 2, -1],
            branch: [0, 0, 0],
            states: ["only"],
            start: [1],
            transition: [[1]],
            rate: [1],
            alphabet: ["A", "C"],
            mutation: 1,
        },
        {
            sequences: ["AAA", "ACA", "AGA"],
            parent: [3, 3, 4, 4, -1],
            branch: [0.5, 0.5, 0.5, 0.5, 0],
            states: ["slow", "fast", "mid"],
            start: [0.2, 0.5, 0.3],
            transition: [
                [0.8, 0.1, 0.1],
                [0.1, 0.8, 0.1],
                [0.2, 0.2, 0.6],
            ],
            rate: [0.5, 2, 1],
            alphabet: ["A", "C"],
            mutation: 0.7,
        },
    ];

    it("matches brute-force enumeration of hidden paths and ancestral states", () => {
        for (const model of models) {
            expect(answer(model)).toBeCloseTo(brute(model), 9);
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});
