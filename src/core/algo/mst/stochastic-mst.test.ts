/**
 * stochastic-mst.test.ts – Prim-based oracle and property tests.
 */

import { describe, expect, it } from "vitest";
import stochasticMst from "./stochastic-mst";

type ProbEdge = [string, string, number, number];

const VERTICES = ["A", "B", "C", "D"];
const EDGES: ProbEdge[] = [
    ["A", "B", 2, 0.9],
    ["B", "C", 1, 0.8],
    ["C", "D", 3, 0.7],
    ["A", "D", 8, 0.6],
    ["A", "C", 5, 0.5],
];

/** Independent oracle: enumerate subsets and use Prim instead of Kruskal. */
function oracle(
    vertices: string[],
    edges: ProbEdge[],
): { expected: number; connected: number } {
    let expected = 0;
    let connected = 0;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        let probability = 1;
        for (let e = 0; e < edges.length; e += 1) {
            const p = edges[e]![3];
            probability *= (mask >> e) & 1 ? p : 1 - p;
        }
        if (probability === 0) {
            continue;
        }
        const present = edges.filter((_, e) => (mask >> e) & 1);
        const outcome = prim(vertices, present);
        expected += probability * outcome.weight;
        if (outcome.connected) {
            connected += probability;
        }
    }
    return { expected, connected };
}

function prim(vertices: string[], edges: ProbEdge[]): { weight: number; connected: boolean } {
    if (vertices.length <= 1) {
        return { weight: 0, connected: true };
    }
    const inTree = new Set<string>();
    const best = new Map<string, number>(vertices.map((v) => [v, Infinity]));
    best.set(vertices[0]!, 0);
    let weight = 0;
    while (inTree.size < vertices.length) {
        let pick = "";
        let pickWeight = Infinity;
        for (const [v, w] of best) {
            if (!inTree.has(v) && w < pickWeight) {
                pick = v;
                pickWeight = w;
            }
        }
        if (pick === "" || !Number.isFinite(pickWeight)) {
            return { weight: 0, connected: false };
        }
        inTree.add(pick);
        weight += pickWeight;
        for (const [a, b, w] of edges) {
            if (a === pick && !inTree.has(b) && w < (best.get(b) ?? Infinity)) {
                best.set(b, w);
            }
            if (b === pick && !inTree.has(a) && w < (best.get(a) ?? Infinity)) {
                best.set(a, w);
            }
        }
    }
    return { weight, connected: true };
}

describe("Stochastic MST", () => {
    it("matches the Prim-based oracle for expectation and connectivity", () => {
        const frames = [...stochasticMst.run(stochasticMst.defaultInput)];
        const last = frames[frames.length - 1]!;
        const truth = oracle(VERTICES, EDGES);
        expect(Number(last.meta.expectedWeight)).toBeCloseTo(truth.expected, 9);
        expect(Number(last.meta.connectionProbability)).toBeCloseTo(truth.connected, 9);
    });

    it("reduces to the ordinary MST when every edge survives", () => {
        const sure = EDGES.map(([a, b, w]) => [a, b, w, 1] as ProbEdge);
        const frames = [...stochasticMst.run({ vertices: VERTICES, edges: sure })];
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta.connectionProbability)).toBeCloseTo(1, 12);
        // Prim on the sure graph: 2 + 1 + 3 = 6.
        expect(Number(last.meta.expectedWeight)).toBeCloseTo(6, 9);
    });

    it("returns zero when no edge survives", () => {
        const dead = EDGES.map(([a, b, w]) => [a, b, w, 0] as ProbEdge);
        const frames = [...stochasticMst.run({ vertices: VERTICES, edges: dead })];
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta.expectedWeight)).toBe(0);
        expect(Number(last.meta.connectionProbability)).toBe(0);
    });

    it("keeps the conditional expectation between the extreme MST weights", () => {
        const frames = [...stochasticMst.run(stochasticMst.defaultInput)];
        const last = frames[frames.length - 1]!;
        const conditional = Number(last.meta.conditionalExpectedWeight);
        expect(conditional).toBeGreaterThanOrEqual(0);
        expect(conditional).toBeLessThanOrEqual(11);
    });

    it("yields well-formed frames and terminates", () => {
        const generator = stochasticMst.run(stochasticMst.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(frames);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(stochasticMst.pseudocode?.length ?? 0);
            for (const edge of frame.edges) {
                expect(frame.entities.some((e) => e.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((e) => e.id === edge.targetId)).toBe(true);
            }
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("is deterministic for the same input", () => {
        const first = [...stochasticMst.run(stochasticMst.defaultInput)];
        const second = [...stochasticMst.run(stochasticMst.defaultInput)];
        expect(second).toEqual(first);
    });
});
