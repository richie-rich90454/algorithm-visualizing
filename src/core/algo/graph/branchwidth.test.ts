/**
 * branchwidth.test.ts - Independent exhaustive decomposition search, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./branchwidth";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function popcount(value: number): number {
    let x = value;
    let count = 0;
    while (x !== 0) {
        x &= x - 1;
        count += 1;
    }
    return count;
}

/** Independent oracle: exhaustively try every binary split, no memoization. */
function oracle(adjacency: Adj): number {
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(vertices.map((v, i) => [v, i]));
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (u === v || seen.has(key)) continue;
            seen.add(key);
            edges.push([u, v]);
        }
    }
    const m = edges.length;
    if (m === 0) return 0;
    const edgeMasks = edges.map(
        ([u, v]) => (1 << (index.get(u) as number)) | (1 << (index.get(v) as number)),
    );
    const boundaryOf = (mask: number): number => {
        let result = 0;
        for (let i = 0; i < m; i += 1) if ((mask >> i) & 1) result |= edgeMasks[i];
        return result;
    };
    const solve = (mask: number): number => {
        if (popcount(mask) <= 1) return 0;
        const low = mask & -mask;
        let best = Infinity;
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            if ((sub & low) === 0) continue;
            const other = mask ^ sub;
            const middle = popcount(boundaryOf(sub) & boundaryOf(other));
            best = Math.min(best, Math.max(solve(sub), solve(other), middle));
        }
        return best;
    };
    return Math.max(1, solve((1 << m) - 1));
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

describe("Branchwidth", () => {
    it("matches an exhaustive decomposition oracle", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"], E: ["D"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C", "D", "E"] },
            {
                A: ["B", "C"],
                B: ["A", "C"],
                C: ["A", "B"],
                D: ["E", "F"],
                E: ["D", "F"],
                F: ["D", "E"],
            },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(Number(last.meta["branchwidth"])).toBe(oracle(graph));
        }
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
