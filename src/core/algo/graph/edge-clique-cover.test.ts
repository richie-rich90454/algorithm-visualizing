import { describe, expect, it } from "vitest";
import mod from "./edge-clique-cover";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

/** Independent set-cover DP over every clique of the graph. */
function oracleCover(edges: Array<[string, string]>): number {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const edgeId = new Map<string, number>();
    edges.forEach(([a, b], i) => {
        const key = [a, b].sort().join("|");
        edgeId.set(key, i);
    });
    const adjacency = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of edges) {
        const i = index.get(a)!;
        const j = index.get(b)!;
        adjacency[i]!.add(j);
        adjacency[j]!.add(i);
    }
    const cliqueMasks: number[] = [];
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const vertices = [...Array(n).keys()].filter((i) => (mask >> i) & 1);
        let clique = true;
        for (let i = 0; i < vertices.length; i += 1) {
            for (let j = i + 1; j < vertices.length; j += 1) {
                if (!adjacency[vertices[i]!]!.has(vertices[j]!)) clique = false;
            }
        }
        if (!clique) continue;
        let edgeMask = 0;
        for (let i = 0; i < vertices.length; i += 1) {
            for (let j = i + 1; j < vertices.length; j += 1) {
                const key = [labels[vertices[i]!], labels[vertices[j]!]].sort().join("|");
                const id = edgeId.get(key);
                if (id !== undefined) edgeMask |= 1 << id;
            }
        }
        cliqueMasks.push(edgeMask);
    }
    const full = (1 << edges.length) - 1;
    const dp = new Array<number>(full + 1).fill(Number.POSITIVE_INFINITY);
    dp[0] = 0;
    for (let mask = 0; mask < full; mask += 1) {
        if (!Number.isFinite(dp[mask]!)) continue;
        for (const clique of cliqueMasks) {
            const next = mask | clique;
            if (next !== mask) dp[next] = Math.min(dp[next]!, dp[mask]! + 1);
        }
    }
    return dp[full] ?? 0;
}

describe("Minimum Edge Clique Cover", () => {
    it("matches an independent set-cover DP on the default graph", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta;
        expect(meta["coverSize"]).toBe(oracleCover(input.edges));
    });

    it("produces a valid cover whose cliques are complete", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta;
        const cover = meta["bestCover"] as string[];
        const adjacency = new Set(input.edges.map(([a, b]) => [a, b].sort().join("|")));
        const covered = new Set<string>();
        for (const group of cover) {
            const vertices = group.split(",");
            for (let i = 0; i < vertices.length; i += 1) {
                for (let j = i + 1; j < vertices.length; j += 1) {
                    const key = [vertices[i]!, vertices[j]!].sort().join("|");
                    expect(adjacency.has(key)).toBe(true);
                    covered.add(key);
                }
            }
        }
        for (const [a, b] of input.edges) expect(covered.has([a, b].sort().join("|"))).toBe(true);
    });

    it("agrees with the oracle on a triangle-free graph and on a complete graph", () => {
        for (const edges of [
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "A"],
            ] as Array<[string, string]>,
            [
                ["A", "B"],
                ["A", "C"],
                ["A", "D"],
                ["B", "C"],
                ["B", "D"],
                ["C", "D"],
            ] as Array<[string, string]>,
        ]) {
            const frames = [...mod.run({ edges })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]!.meta;
            expect(meta["coverSize"]).toBe(oracleCover(edges));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
