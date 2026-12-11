import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import frustration from "./frustration-index-exact";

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

type SignedEdge = [string, string, number];

/** Independent oracle: enumerate every two-coloring with vertex 0 fixed. */
function referenceFrustration(edges: SignedEdge[]): number {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((v, i) => [v, i]));
    let best = edges.length;
    for (let mask = 0; mask < 1 << Math.max(0, n - 1); mask += 1) {
        const side = Array<number>(n).fill(1);
        for (let i = 1; i < n; i += 1) {
            side[i] = ((mask >> (i - 1)) & 1) === 1 ? 1 : -1;
        }
        let cost = 0;
        for (const [a, b, sign] of edges) {
            const u = index.get(a) as number;
            const v = index.get(b) as number;
            const same = side[u] === side[v];
            if ((sign > 0 && !same) || (sign < 0 && same)) {
                cost += 1;
            }
        }
        best = Math.min(best, cost);
    }
    return best;
}

function collect(input: unknown): VisualFrame[] {
    return [...frustration.run(input)];
}

describe("Frustration Index (Exact)", () => {
    it("matches an independent exhaustive oracle on the default graph", () => {
        const edges = (frustration.defaultInput as { edges: SignedEdge[] }).edges;
        const frames = collect(frustration.defaultInput);
        const last = frames[frames.length - 1];
        expect(last?.meta.frustration).toBe(referenceFrustration(edges));
    });

    it("handles known cases: trees, triangles, and complete negative graphs", () => {
        const cases: SignedEdge[][] = [
            [["A", "B", 1]],
            [["A", "B", -1]],
            [
                ["A", "B", -1],
                ["B", "C", 1],
                ["C", "D", -1],
                ["D", "A", 1],
            ],
            [
                ["A", "B", -1],
                ["B", "C", -1],
                ["C", "A", -1],
            ],
            [
                ["A", "B", -1],
                ["A", "C", -1],
                ["A", "D", -1],
                ["B", "C", -1],
                ["B", "D", -1],
                ["C", "D", -1],
            ],
            [
                ["A", "B", 1],
                ["B", "C", -1],
                ["C", "D", 1],
                ["D", "E", -1],
                ["E", "A", 1],
            ],
        ];
        for (const edges of cases) {
            const expected = referenceFrustration(edges);
            const frames = collect({ edges });
            const last = frames[frames.length - 1];
            expect(last?.meta.frustration).toBe(expected);
        }
    });

    it("reports a partition whose cost equals the frustration index", () => {
        const edges = (frustration.defaultInput as { edges: SignedEdge[] }).edges;
        const frames = collect(frustration.defaultInput);
        const last = frames[frames.length - 1];
        const partition = last?.meta.bestPartition as string[];
        const side = new Map(partition.map((entry) => entry.split(":") as [string, string]));
        let cost = 0;
        for (const [a, b, sign] of edges) {
            const same = side.get(a) === side.get(b);
            if ((sign > 0 && !same) || (sign < 0 && same)) {
                cost += 1;
            }
        }
        expect(cost).toBe(last?.meta.frustration);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(frustration.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(frustration.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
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
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(frustration.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(frustration.defaultInput).length;
        expect(count).toBeLessThan(5000);
        expect(JSON.stringify(collect(frustration.defaultInput))).toBe(
            JSON.stringify(collect(frustration.defaultInput)),
        );
    });
});
