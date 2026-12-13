/**
 * equitable-coloring.test.ts - Independent exhaustive k-coloring oracle,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./equitable-coloring";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function oracle(adjacency: Adj): number {
    const vertices = verticesOf(adjacency);
    const n = vertices.length;
    if (n === 0) return 0;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const edges: Array<[number, number]> = [];
    for (const [u, targets] of Object.entries(adjacency)) {
        for (const v of targets) {
            const a = index.get(u) as number;
            const b = index.get(v) as number;
            if (a < b) edges.push([a, b]);
        }
    }
    const color = new Array<number>(n).fill(0);
    for (let k = 1; k <= n; k += 1) {
        const total = k ** n;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            const used = new Set<number>();
            for (let i = 0; i < n; i += 1) {
                color[i] = rest % k;
                rest = Math.floor(rest / k);
                used.add(color[i]);
            }
            if (used.size !== k) continue;
            let proper = true;
            for (const [a, b] of edges) {
                if (color[a] === color[b]) {
                    proper = false;
                    break;
                }
            }
            if (!proper) continue;
            const sizes = new Array<number>(k).fill(0);
            for (let i = 0; i < n; i += 1) sizes[color[i]] += 1;
            if (Math.max(...sizes) - Math.min(...sizes) <= 1) return k;
        }
    }
    return n;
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

describe("Equitable Coloring", () => {
    it("matches an independent exhaustive coloring oracle", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] },
            { A: [], B: [], C: [] },
            { A: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(Number(last.meta["equitableChromaticNumber"])).toBe(oracle(graph));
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
