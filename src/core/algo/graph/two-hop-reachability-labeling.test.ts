/**
 * two-hop-reachability-labeling.test.ts - Brute-force reachability oracle,
 * label soundness, query exactness, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./two-hop-reachability-labeling";

type Adj = Record<string, string[]>;

function reachability(adjacency: Adj): Map<string, Set<string>> {
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const result = new Map<string, Set<string>>();
    for (const start of vertices) {
        const seen = new Set<string>([start]);
        const stack = [start];
        while (stack.length > 0) {
            const current = stack.pop() as string;
            for (const raw of adjacency[current] ?? []) {
                const next = String(raw);
                if (!seen.has(next)) {
                    seen.add(next);
                    stack.push(next);
                }
            }
        }
        result.set(start, seen);
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

const GRAPHS: Adj[] = [
    (mod.defaultInput as { graph: Adj }).graph,
    { A: ["B"], B: ["C"], C: ["D"], D: [] },
    { A: ["B", "C"], B: ["D"], C: ["D"], D: ["A"] },
    { A: [], B: [], C: [] },
];

describe("Two-Hop Reachability Labeling", () => {
    it("answers every reachability query exactly", () => {
        for (const adjacency of GRAPHS) {
            const frames = [...mod.run({ graph: adjacency })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const out = final?.["out"] as Record<string, string[]>;
            const incoming = final?.["in"] as Record<string, string[]>;
            const reach = reachability(adjacency);
            for (const [u, targets] of reach) {
                for (const [v, sources] of reach) {
                    const viaLabel = (out[u] ?? []).some((hub) =>
                        (incoming[v] ?? []).includes(hub),
                    );
                    expect(viaLabel).toBe(targets.has(v));
                }
            }
        }
    });

    it("only stores sound labels", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const out = final?.["out"] as Record<string, string[]>;
        const incoming = final?.["in"] as Record<string, string[]>;
        const reach = reachability((mod.defaultInput as { graph: Adj }).graph);
        for (const [u, hubs] of Object.entries(out)) {
            for (const hub of hubs) expect(reach.get(u)?.has(hub)).toBe(true);
        }
        for (const [v, hubs] of Object.entries(incoming)) {
            for (const hub of hubs) expect(reach.get(hub)?.has(v)).toBe(true);
        }
        const hops = final?.["hops"] as string[];
        expect(new Set(hops).size).toBe(hops.length);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
