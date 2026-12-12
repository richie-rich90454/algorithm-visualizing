/**
 * bicircular-matroid-basis.test.ts - Exhaustive pseudoforest oracle, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bicircular-matroid-basis";

type Edge = [string, string, number];

/** A component with v vertices and e edges is a pseudoforest iff e ≤ v. */
function isPseudoforest(vertices: string[], edges: Edge[], subset: number[]): boolean {
    const parent = new Map(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };
    for (const index of subset) {
        const [a, b] = edges[index] ?? [];
        if (!a || !b) {
            continue;
        }
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
        }
    }
    const vertexCount = new Map<string, number>();
    const edgeCount = new Map<string, number>();
    for (const vertex of vertices) {
        const root = find(vertex);
        vertexCount.set(root, (vertexCount.get(root) ?? 0) + 1);
    }
    for (const index of subset) {
        const [a] = edges[index] ?? [];
        if (a) {
            const root = find(a);
            edgeCount.set(root, (edgeCount.get(root) ?? 0) + 1);
        }
    }
    for (const [root, v] of vertexCount) {
        if ((edgeCount.get(root) ?? 0) > v) {
            return false;
        }
    }
    return true;
}

function oracle(vertices: string[], edges: Edge[]): { rank: number; weight: number } {
    let rank = 0;
    let weight = Infinity;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const subset = edges.map((_, i) => i).filter((i) => (mask & (1 << i)) !== 0);
        if (!isPseudoforest(vertices, edges, subset)) {
            continue;
        }
        const total = subset.reduce((sum, i) => sum + (edges[i]?.[2] ?? 0), 0);
        if (subset.length > rank || (subset.length === rank && total < weight)) {
            rank = subset.length;
            weight = total;
        }
    }
    return { rank, weight };
}

describe("Bicircular Matroid Basis", () => {
    it("matches the exhaustive oracle on the default input", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: Edge[] };
        const expected = oracle(input.vertices, input.edges);
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        expect(last?.meta["accepted"]).toBe(expected.rank);
        expect(last?.meta["totalWeight"]).toBe(expected.weight);
    });

    it("produces a maximal pseudoforest", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: Edge[] };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        const acceptedIds = new Set(
            last?.edges.filter((edge) => edge.state === "sorted").map((edge) => edge.id) ?? [],
        );
        const accepted = input.edges
            .map((_, i) => i)
            .filter((i) => acceptedIds.has(`edge-${i}`));
        expect(isPseudoforest(input.vertices, input.edges, accepted)).toBe(true);
        for (let i = 0; i < input.edges.length; i += 1) {
            if (!accepted.includes(i)) {
                expect(isPseudoforest(input.vertices, input.edges, [...accepted, i])).toBe(false);
            }
        }
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
