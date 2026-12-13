/**
 * disparity-filter.test.ts - Independent alpha recomputation, backbone
 * monotonicity, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./disparity-filter";
import type { VisualFrame } from "@/types";

type WeightedNeighbors = Array<[string, number] | string>;
type Adj = Record<string, WeightedNeighbors>;

interface OracleResult {
    kept: Set<string>;
    alpha: Map<string, number>;
}

/** Independent recomputation straight from the documented null model. */
function oracle(graph: Adj, alpha0: number): OracleResult {
    const pairWeights = new Map<string, number[]>();
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const entry of neighbors) {
            const v = Array.isArray(entry) ? entry[0] : entry;
            const w = Array.isArray(entry) ? entry[1] : 1;
            if (u === v || !(w > 0)) continue;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            const list = pairWeights.get(key) ?? [];
            list.push(w);
            pairWeights.set(key, list);
        }
    }
    const weight = new Map(
        [...pairWeights].map(([key, list]) => [
            key,
            list.reduce((sum, w) => sum + w, 0) / list.length,
        ]),
    );
    const strength = new Map<string, number>();
    const degree = new Map<string, number>();
    for (const [key, w] of weight) {
        const [a, b] = key.split("|") as [string, string];
        strength.set(a, (strength.get(a) ?? 0) + w);
        strength.set(b, (strength.get(b) ?? 0) + w);
        degree.set(a, (degree.get(a) ?? 0) + 1);
        degree.set(b, (degree.get(b) ?? 0) + 1);
    }
    const alpha = new Map<string, number>();
    const kept = new Set<string>();
    for (const key of [...weight.keys()].sort()) {
        const [a, b] = key.split("|") as [string, string];
        const side = (from: string): number => {
            const k = degree.get(from) ?? 0;
            if (k <= 1) return 0;
            const p = (weight.get(key) ?? 0) / (strength.get(from) ?? 1);
            return (1 - p) ** (k - 1);
        };
        const best = Math.min(side(a), side(b));
        alpha.set(key, best);
        if (best < alpha0) kept.add(key);
    }
    return { kept, alpha };
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Disparity Filter", () => {
    const graph: Adj = {
        A: [
            ["B", 5],
            ["C", 1],
            ["D", 1],
        ],
        B: [
            ["A", 5],
            ["C", 1],
        ],
        C: [
            ["A", 1],
            ["B", 1],
            ["D", 3],
        ],
        D: [
            ["A", 1],
            ["C", 3],
        ],
    };

    it("matches an independent recomputation of alphas and the backbone", () => {
        for (const alpha0 of [0.05, 0.2, 0.5, 1]) {
            const frames = collect({ graph, alpha0 });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            const expected = oracle(graph, alpha0);
            expect(new Set(last.meta["keptEdges"] as string[])).toEqual(expected.kept);
            const alphas = last.meta["alphas"] as number[];
            const keys = [...expected.alpha.keys()].sort();
            keys.forEach((key, index) => {
                expect(alphas[index]).toBeCloseTo(expected.alpha.get(key) as number, 5);
            });
        }
    });

    it("keeps a superset of edges as alpha0 grows and always keeps leaf edges", () => {
        const small: Adj = {
            A: [["B", 1]],
            B: [
                ["A", 1],
                ["C", 4],
            ],
            C: [["B", 4]],
        };
        const low = new Set(
            collect({ graph: small, alpha0: 0.01 }).at(-1)!.meta["keptEdges"] as string[],
        );
        const high = new Set(
            collect({ graph: small, alpha0: 0.9 }).at(-1)!.meta["keptEdges"] as string[],
        );
        for (const edge of low) expect(high.has(edge)).toBe(true);
        expect(high.has("A|B")).toBe(true);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
