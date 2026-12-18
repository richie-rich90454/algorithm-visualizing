/**
 * shortest-path-dag.test.ts – Bellman-Ford oracle, custom-graph vertex set, and
 * termination checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import shortestPathDag from "./shortest-path-dag";

type WAdj = Record<string, Array<[string, number]>>;

/** Independent oracle that also tolerates negative weights (DAG inputs may have them). */
function bellmanFord(graph: WAdj, start: string, target: string): number {
    const labels = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((vs) => vs.map(([v]) => v)),
        ]),
    ];
    const dist = new Map<string, number>(labels.map((v) => [v, Infinity]));
    dist.set(start, 0);
    for (let pass = 0; pass < labels.length; pass += 1) {
        let changed = false;
        for (const [u, list] of Object.entries(graph)) {
            for (const [v, w] of list) {
                const du = dist.get(u) ?? Infinity;
                if (du + w < (dist.get(v) ?? Infinity)) {
                    dist.set(v, du + w);
                    changed = true;
                }
            }
        }
        if (!changed) break;
    }
    return dist.get(target) ?? Infinity;
}

function finalFrame(input: unknown): VisualFrame {
    const frames = [...shortestPathDag.run(input)];
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    return frames[frames.length - 1] as VisualFrame;
}

describe("ShortestPathDag", () => {
    it("matches a Bellman-Ford oracle on the default DAG", () => {
        const input = shortestPathDag.defaultInput as {
            graph: WAdj;
            start: string;
            target: string;
        };
        const last = finalFrame(input);
        expect(last.meta["distance"]).toBe(bellmanFord(input.graph, input.start, input.target));
    });

    it("derives its vertex set from a custom graph", () => {
        const graph: WAdj = { X: [["Y", 2]], Y: [["Z", -1]], Z: [] };
        const last = finalFrame({ graph, start: "X", target: "Z" });
        expect(last.meta["distance"]).toBe(bellmanFord(graph, "X", "Z"));
        expect(last.meta["distance"]).toBe(1);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = shortestPathDag.run(shortestPathDag.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
