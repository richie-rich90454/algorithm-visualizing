/**
 * optimal-leaf-ordering.test.ts - Exhaustive permutation oracle, frame shape,
 * full pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./optimal-leaf-ordering";

interface Model {
    parent: number[];
    similarity: number[][];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function childrenOf(parent: number[]): number[][] {
    const children: number[][] = parent.map(() => []);
    parent.forEach((p, node) => {
        if (p >= 0) {
            children[p]?.push(node);
        }
    });
    return children;
}

/** Leaf set of every subtree. */
function leafSets(parent: number[]): number[][] {
    const children = childrenOf(parent);
    const sets: number[][] = parent.map(() => []);
    const visit = (node: number): number[] => {
        const kids = children[node] ?? [];
        if (kids.length === 0) {
            sets[node] = [node];
            return sets[node] as number[];
        }
        const merged = kids.flatMap((kid) => visit(kid));
        sets[node] = merged;
        return merged;
    };
    const root = parent.findIndex((p) => p < 0);
    visit(root);
    return sets;
}

function permutations(values: number[]): number[][] {
    if (values.length <= 1) {
        return [values.slice()];
    }
    const out: number[][] = [];
    for (let index = 0; index < values.length; index += 1) {
        const rest = [...values.slice(0, index), ...values.slice(index + 1)];
        for (const tail of permutations(rest)) {
            out.push([values[index] as number, ...tail]);
        }
    }
    return out;
}

function compatible(order: number[], sets: number[][]): boolean {
    const position = new Map(order.map((leaf, index) => [leaf, index]));
    for (const set of sets) {
        if (!set || set.length === 0) {
            continue;
        }
        const positions = set.map((leaf) => position.get(leaf) ?? -1).sort((a, b) => a - b);
        if ((positions[positions.length - 1] as number) - (positions[0] as number) !== set.length - 1) {
            return false;
        }
    }
    return true;
}

function scoreOf(order: number[], similarity: number[][]): number {
    let total = 0;
    for (let index = 0; index + 1 < order.length; index += 1) {
        total += similarity[order[index] as number]?.[order[index + 1] as number] ?? 0;
    }
    return total;
}

/** Independent oracle: best compatible permutation, by brute force. */
function brute(model: Model): { score: number; order: number[] } {
    const leaves = childrenOf(model.parent).filter((kids) => kids.length === 0).length;
    const sets = leafSets(model.parent);
    let bestScore = Number.NEGATIVE_INFINITY;
    let bestOrder: number[] = [];
    for (const order of permutations(Array.from({ length: leaves }, (_, index) => index))) {
        if (!compatible(order, sets)) {
            continue;
        }
        const score = scoreOf(order, model.similarity);
        if (score > bestScore) {
            bestScore = score;
            bestOrder = order;
        }
    }
    return { score: bestScore, order: bestOrder };
}

describe("OptimalLeafOrdering", () => {
    const models: Model[] = [
        mod.defaultInput as Model,
        {
            parent: [2, 2, -1],
            similarity: [
                [0, 5],
                [5, 0],
            ],
        },
        {
            parent: [3, 3, 4, 4, -1],
            similarity: [
                [0, 1, 9],
                [1, 0, 2],
                [9, 2, 0],
            ],
        },
        {
            parent: [4, 4, 5, 5, 6, 6, -1],
            similarity: [
                [0, 3, 1, 8],
                [3, 0, 2, 1],
                [1, 2, 0, 4],
                [8, 1, 4, 0],
            ],
        },
    ];

    it("matches the exhaustive permutation oracle", () => {
        for (const model of models) {
            const frames = collect(model);
            const last = frames[frames.length - 1];
            const expected = brute(model);
            expect(Number(last?.meta["bestScore"])).toBe(expected.score);
            const order = last?.meta["bestOrder"] as number[];
            expect(compatible(order, leafSets(model.parent))).toBe(true);
            expect(scoreOf(order, model.similarity)).toBe(expected.score);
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
