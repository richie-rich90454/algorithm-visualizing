/**
 * multicut.test.ts - Brute-force minimum multicut, cut validity, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./multicut";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;
type Pair = [string, string];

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
        expect(frame.meta).toBeDefined();
    });
}

function edgeList(adjacency: Adj): Array<[string, string]> {
    const vertices = Object.keys(adjacency).sort();
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const b of adjacency[a] ?? []) {
            if (!adjacency[b] || a === b) continue;
            const key = [a, b].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            out.push([a, b]);
        }
    }
    return out;
}

function connected(adjacency: Adj, s: string, t: string, removed: Set<string>): boolean {
    if (s === t) return true;
    const seen = new Set([s]);
    const queue = [s];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        if (u === t) return true;
        for (const raw of adjacency[u] ?? []) {
            const w = String(raw);
            if (seen.has(w) || removed.has([u, w].sort().join("|"))) continue;
            seen.add(w);
            queue.push(w);
        }
    }
    return false;
}

function bruteMinMulticut(adjacency: Adj, terminals: Pair[]): number {
    const edges = edgeList(adjacency);
    let best = edges.length;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        let count = 0;
        for (let i = 0; i < edges.length; i += 1) if (mask & (1 << i)) count += 1;
        if (count >= best) continue;
        const removed = new Set<string>();
        for (let i = 0; i < edges.length; i += 1) {
            if (mask & (1 << i)) removed.add([edges[i][0], edges[i][1]].sort().join("|"));
        }
        const ok = terminals.every(([s, t]) => !connected(adjacency, s, t, removed));
        if (ok) best = count;
    }
    return best;
}

describe("Minimum Multicut", () => {
    it("matches a brute-force minimum over all edge subsets", () => {
        const cases: Array<{ adjacency: Adj; terminals: Pair[] }> = [
            mod.defaultInput as { adjacency: Adj; terminals: Pair[] },
            {
                adjacency: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
                terminals: [["A", "D"]],
            },
            {
                adjacency: {
                    A: ["B", "C"],
                    B: ["A", "D"],
                    C: ["A", "D"],
                    D: ["B", "C"],
                },
                terminals: [
                    ["A", "D"],
                    ["B", "C"],
                ],
            },
        ];
        for (const { adjacency, terminals } of cases) {
            const frames = [...mod.run({ adjacency, terminals })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            expect(Number(meta?.["minCut"])).toBe(bruteMinMulticut(adjacency, terminals));
        }
    });

    it("reports a cut that really separates every pair", () => {
        const { adjacency, terminals } = mod.defaultInput as {
            adjacency: Adj;
            terminals: Pair[];
        };
        const frames = [...mod.run({ adjacency, terminals })];
        const meta = frames[frames.length - 1]?.meta;
        const removed = new Set<string>();
        for (const id of String(meta?.["cutEdges"] ?? "")
            .split(",")
            .filter(Boolean)) {
            const [a, b] = id.replace(/^edge-/, "").split("-");
            removed.add([a, b].sort().join("|"));
        }
        for (const [s, t] of terminals) {
            expect(connected(adjacency, s, t, removed)).toBe(false);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect([...lines].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_v, i) => i),
        );
    });

    it("is deterministic for a fixed input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("handles a graph without terminal pairs", () => {
        const frames = [...mod.run({ adjacency: { A: ["B"], B: ["A"] }, terminals: [] })];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["minCut"]).toBe(0);
    });
});
