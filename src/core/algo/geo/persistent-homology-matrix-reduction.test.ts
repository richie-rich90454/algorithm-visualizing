/**
 * persistent-homology-matrix-reduction.test.ts – Betti-number oracle from
 * boundary-matrix ranks, exact barcode on the default triangle, frame shape,
 * termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./persistent-homology-matrix-reduction";
import type { VisualFrame } from "@/types";

interface SimplexInput {
    vertices: number[];
    value: number;
}

interface Simplex {
    vertices: number[];
    dim: number;
    value: number;
    key: string;
}

type Pair = [number, number, number];
type Essential = [number, number];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function keyOf(vertices: number[]): string {
    return [...vertices].sort((a, b) => a - b).join("-");
}

function parse(raw: SimplexInput[]): Simplex[] {
    return raw.map((entry) => {
        const vertices = [...entry.vertices].sort((a, b) => a - b);
        return { vertices, dim: vertices.length - 1, value: entry.value, key: keyOf(vertices) };
    });
}

/** Rank over GF(2) by Gaussian elimination. */
function rankGF2(vectors: number[][]): number {
    const basis: number[][] = [];
    for (const vector of vectors) {
        let v = [...vector];
        for (const b of basis) {
            const pivot = b.findIndex((x) => x === 1);
            if ((v[pivot] ?? 0) === 1) {
                v = v.map((x, i) => x ^ (b[i] ?? 0));
            }
        }
        if (v.some((x) => x === 1)) {
            basis.push(v);
        }
    }
    return basis.length;
}

/** Rank of the boundary map from d-simplices to (d−1)-simplices. */
function boundaryRank(prefix: Simplex[], d: number): number {
    const lower = prefix.filter((s) => s.dim === d - 1);
    const upper = prefix.filter((s) => s.dim === d);
    const rowOf = new Map<string, number>();
    lower.forEach((s, index) => rowOf.set(s.key, index));
    const vectors: number[][] = upper.map((simplex) => {
        const vector = new Array<number>(lower.length).fill(0);
        for (let skip = 0; skip < simplex.vertices.length; skip += 1) {
            const facet = simplex.vertices.filter((_, position) => position !== skip);
            const row = rowOf.get(keyOf(facet));
            if (row !== undefined) vector[row] = 1;
        }
        return vector;
    });
    return rankGF2(vectors);
}

function bettiFromBarcode(pairs: Pair[], essential: Essential[], t: number, d: number): number {
    let count = 0;
    for (const [dim, birth, death] of pairs) {
        if (dim === d && birth <= t && t < death) count += 1;
    }
    for (const [dim, birth] of essential) {
        if (dim === d && birth <= t) count += 1;
    }
    return count;
}

describe("PersistentHomologyMatrixReduction", () => {
    it("reports the expected barcode for the default triangle", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        const pairs = (last?.meta["pairs"] as Pair[]).map((p) => `${p[0]}:${p[1]}-${p[2]}`).sort();
        const essential = (last?.meta["essential"] as Essential[]).map((p) => `${p[0]}:${p[1]}`).sort();
        expect(pairs).toEqual(["0:0.5-1.5", "0:1-2", "1:2.5-3"]);
        expect(essential).toEqual(["0:0"]);
    });

    it("matches Betti numbers from boundary ranks at every filtration value", () => {
        const raw = (mod.defaultInput as { simplices: SimplexInput[] }).simplices;
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        const pairs = last?.meta["pairs"] as Pair[];
        const essential = last?.meta["essential"] as Essential[];
        const simplices = parse(raw);
        const values = [...new Set(simplices.map((s) => s.value))].sort((a, b) => a - b);

        for (const t of values) {
            const prefix = simplices.filter((s) => s.value <= t);
            const maxDim = Math.max(0, ...prefix.map((s) => s.dim));
            for (let d = 0; d <= maxDim + 1; d += 1) {
                const nd = prefix.filter((s) => s.dim === d).length;
                const rankD = boundaryRank(prefix, d);
                const rankD1 = boundaryRank(prefix, d + 1);
                const expected = nd - rankD - rankD1;
                expect(bettiFromBarcode(pairs, essential, t, d)).toBe(expected);
            }
        }
    });

    it("emits well-formed matrix frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("matrix");
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
