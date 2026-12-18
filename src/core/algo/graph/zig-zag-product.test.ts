import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./zig-zag-product";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

const G: Record<string, string[]> = {
    A: ["B", "C", "D"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D"],
    D: ["A", "B", "C"],
};
const H: Record<string, string[]> = { "0": ["1", "2"], "1": ["0", "2"], "2": ["0", "1"] };

interface Rotation {
    labels: string[];
    rot: Array<Array<{ to: number; label: number }>>;
}

function rotationOf(adj: Record<string, string[]>): Rotation {
    const labels = Object.keys(adj).sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const neighbors = labels.map((label) => [...new Set(adj[label] ?? [])].sort());
    const local = new Map<string, Map<string, number>>();
    labels.forEach((label, i) => {
        local.set(label, new Map(neighbors[i]!.map((next, j) => [next, j])));
    });
    const rot = labels.map((label, i) =>
        neighbors[i]!.map((next, j) => ({
            to: index.get(next)!,
            label: local.get(next)!.get(label) ?? 0,
        })),
    );
    return { labels, rot };
}

/** Independent rotation-map composition for every product vertex. */
function productNeighborhood(): Map<string, Set<string>> {
    const g = rotationOf(G);
    const h = rotationOf(H);
    const out = new Map<string, Set<string>>();
    for (let vi = 0; vi < g.labels.length; vi += 1) {
        for (let ai = 0; ai < h.labels.length; ai += 1) {
            const source = `${g.labels[vi]}-${h.labels[ai]}`;
            const set = new Set<string>();
            for (let i = 0; i < 2; i += 1) {
                for (let j = 0; j < 2; j += 1) {
                    const h1 = h.rot[ai]![i]!;
                    const gStep = g.rot[vi]![h1.to]!;
                    const h2 = h.rot[gStep.label]![j]!;
                    set.add(`${g.labels[gStep.to]}-${h.labels[h2.to]}`);
                }
            }
            out.set(source, set);
        }
    }
    return out;
}

describe("Zig-Zag Product", () => {
    it("is d^2-regular with the expected size and edge count", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames.at(-1)!;
        expect(final.entities.length).toBe(4 * 3);
        expect(final.meta["productVertices"]).toBe(12);
        expect(final.meta["d"]).toBe(2);
        expect(final.meta["D"]).toBe(3);
        expect(final.meta["expectedDegree"]).toBe(4);
        expect(final.meta["productEdges"]).toBe(24);
        expect(final.meta["maxDegree"]).toBe(4);
    });

    it("matches the independent rotation-map composition", () => {
        const final = [...mod.run(mod.defaultInput)].at(-1)!;
        const actual = new Map<string, Set<string>>();
        for (const edge of final.edges) {
            const a = edge.sourceId.replace("node-", "");
            const b = edge.targetId.replace("node-", "");
            if (!actual.has(a)) actual.set(a, new Set());
            if (!actual.has(b)) actual.set(b, new Set());
            actual.get(a)!.add(b);
            actual.get(b)!.add(a);
        }
        for (const [vertex, neighbors] of productNeighborhood()) {
            expect([...(actual.get(vertex) ?? new Set())].sort()).toEqual([...neighbors].sort());
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
