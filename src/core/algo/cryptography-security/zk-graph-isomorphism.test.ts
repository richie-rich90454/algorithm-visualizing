/**
 * zk-graph-isomorphism.test.ts - Independent permutation oracle, composition
 * laws, honest acceptance, cheating failure, frame shape, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod, { areIsomorphic, composePermutations, inversePermutation, permuteGraph } from "./zk-graph-isomorphism";
import type { VisualFrame } from "@/types";

type Graph = number[][];

const G0: Graph = [
    [0, 1, 1, 0],
    [1, 0, 1, 0],
    [1, 1, 0, 1],
    [0, 0, 1, 0],
];
const PI = [2, 0, 3, 1];

/** Independent relabeling with an explicit double loop over old vertices. */
function oraclePermute(graph: Graph, permutation: number[]): Graph {
    const size = graph.length;
    const result = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
    for (let oldI = 0; oldI < size; oldI += 1) {
        for (let oldJ = 0; oldJ < size; oldJ += 1) {
            result[permutation[oldI]!]![permutation[oldJ]!] = graph[oldI]![oldJ]!;
        }
    }
    return result;
}

function permutations(items: number[]): number[][] {
    if (items.length <= 1) return [items];
    const result: number[][] = [];
    for (let i = 0; i < items.length; i += 1) {
        const rest = [...items.slice(0, i), ...items.slice(i + 1)];
        for (const tail of permutations(rest)) result.push([items[i]!, ...tail]);
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(4);
        expect(frame.meta["cols"]).toBe(4);
        expect(frame.entities.length).toBe(16);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Zero-knowledge graph isomorphism", () => {
    it("matches the independent permutation oracle on all permutations", () => {
        for (const permutation of permutations([0, 1, 2, 3])) {
            expect(permuteGraph(G0, permutation)).toEqual(oraclePermute(G0, permutation));
        }
    });

    it("composes and inverts permutations correctly", () => {
        const G1 = oraclePermute(G0, PI);
        for (const permutation of permutations([0, 1, 2, 3])) {
            const inverse = inversePermutation(permutation);
            expect(composePermutations(permutation, inverse)).toEqual([0, 1, 2, 3]);
            expect(composePermutations(inverse, permutation)).toEqual([0, 1, 2, 3]);
        }
        expect(areIsomorphic(G0, G1)).toBe(true);
        const path = [
            [0, 1, 0, 0],
            [1, 0, 1, 0],
            [0, 1, 0, 1],
            [0, 0, 1, 0],
        ];
        const star = [
            [0, 1, 1, 1],
            [1, 0, 0, 0],
            [1, 0, 0, 0],
            [1, 0, 0, 0],
        ];
        expect(areIsomorphic(path, star)).toBe(false);
    });

    it("accepts every honest round", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const checks = frames.filter((frame) => frame.codeLineNumber === 5);
        expect(checks.length).toBe(3);
        expect(checks.every((frame) => frame.meta["accepted"] === true)).toBe(true);
        expect(frames[frames.length - 1]!.meta["roundsAccepted"]).toBe(3);
    });

    it("catches a prover that answers the wrong challenge", () => {
        const G1 = oraclePermute(G0, PI);
        const identity = [0, 1, 2, 3];
        const committed = oraclePermute(G0, identity);
        const bluff = oraclePermute(G1, identity);
        expect(JSON.stringify(bluff)).not.toBe(JSON.stringify(committed));
    });

    it("references every pseudocode line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...referenced].sort()).toEqual((mod.pseudocode ?? []).map((_, index) => index));
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify(frames));

        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
