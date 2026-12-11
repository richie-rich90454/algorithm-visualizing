/**
 * acyclic-vertex-coloring.test.ts - Brute-force acyclic chromatic number,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./acyclic-vertex-coloring";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function edgesOf(adjacency: Adj): Array<[string, string]> {
    const vs = verticesOf(adjacency);
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of vs) {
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

function bruteAcyclicChromaticNumber(adjacency: Adj): number {
    const vs = verticesOf(adjacency);
    const es = edgesOf(adjacency);
    for (let k = 1; k <= Math.max(1, vs.length); k += 1) {
        const total = k ** vs.length;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            const color = new Map<string, number>();
            for (const v of vs) {
                color.set(v, rest % k);
                rest = Math.floor(rest / k);
            }
            let ok = true;
            for (const [a, b] of es) {
                if (color.get(a) === color.get(b)) {
                    ok = false;
                    break;
                }
            }
            if (!ok) continue;
            for (let c = 0; c < k && ok; c += 1) {
                for (let d = c + 1; d < k && ok; d += 1) {
                    const parent = new Map<string, string>();
                    for (const v of vs) {
                        if (color.get(v) === c || color.get(v) === d) parent.set(v, v);
                    }
                    const find = (x: string): string => {
                        let r = x;
                        while (parent.get(r) !== r) r = parent.get(r) as string;
                        return r;
                    };
                    for (const [a, b] of es) {
                        if (!parent.has(a) || !parent.has(b)) continue;
                        const ra = find(a);
                        const rb = find(b);
                        if (ra === rb) {
                            ok = false;
                            break;
                        }
                        parent.set(ra, rb);
                    }
                }
            }
            if (ok) return k;
        }
    }
    return vs.length;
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

describe("Acyclic Vertex Coloring", () => {
    it("matches an independent brute-force acyclic chromatic number", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph, maxColors: verticesOf(graph).length });
            checkFrames(frames);
            const reported = Number(frames.at(-1)?.meta["acyclicChromaticNumber"]);
            expect(reported).toBe(bruteAcyclicChromaticNumber(graph));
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
