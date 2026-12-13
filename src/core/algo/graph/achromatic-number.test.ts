/**
 * achromatic-number.test.ts - Independent set-partition oracle, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./achromatic-number";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function oracle(adjacency: Adj): number {
    const vertices = verticesOf(adjacency);
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const edges: Array<[number, number]> = [];
    for (const [u, targets] of Object.entries(adjacency)) {
        for (const v of targets) {
            const a = index.get(u) as number;
            const b = index.get(v) as number;
            if (a < b) edges.push([a, b]);
        }
    }
    const block = new Array<number>(n).fill(-1);
    let best = 0;
    const evaluate = (used: number): void => {
        for (const [u, v] of edges) if (block[u] === block[v]) return;
        const met = new Set<string>();
        for (const [u, v] of edges) {
            const a = Math.min(block[u], block[v]);
            const b = Math.max(block[u], block[v]);
            met.add(`${a}-${b}`);
        }
        for (let a = 0; a < used; a += 1) {
            for (let b = a + 1; b < used; b += 1) if (!met.has(`${a}-${b}`)) return;
        }
        best = Math.max(best, used);
    };
    const rec = (i: number, used: number): void => {
        if (i === n) {
            evaluate(used);
            return;
        }
        for (let b = 0; b <= used; b += 1) {
            block[i] = b;
            rec(i + 1, b === used ? used + 1 : used);
        }
        block[i] = -1;
    };
    if (n === 0) return 0;
    rec(0, 0);
    return best;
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

describe("Achromatic Number", () => {
    it("matches an independent set-partition oracle", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B"], B: ["A"] },
            { A: [], B: [], C: [] },
            { A: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(Number(last.meta["achromaticNumber"])).toBe(oracle(graph));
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
