/**
 * dixon-rauch-tarjan-mst.test.ts – Tests for the DRT MST filter.
 */

import { describe, expect, it } from "vitest";
import drt from "./dixon-rauch-tarjan-mst";
import type { VisualFrame } from "@/types";

type Input = { vertices: string[]; edges: Array<[string, string, number]>; seed?: number };

function collect(input: unknown = drt.defaultInput): VisualFrame[] {
    return [...drt.run(input)];
}

/** Independent Kruskal. */
function kruskalWeight(input: Input): number {
    const parent = new Map<string, string>();
    const find = (x: string): string => {
        if (!parent.has(x)) {
            parent.set(x, x);
        }
        const p = parent.get(x) as string;
        if (p !== x) {
            const r = find(p);
            parent.set(x, r);
            return r;
        }
        return p;
    };
    let total = 0;
    for (const [u, v, w] of [...input.edges].sort((a, b) => a[2] - b[2])) {
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
            parent.set(ru, rv);
            total += w;
        }
    }
    return total;
}

describe("Dixon-Rauch-Tarjan MST", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? 0).toBeLessThan(drt.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line", () => {
        const lines = new Set(collect().map((f) => f.codeLineNumber));
        for (let i = 0; i < (drt.pseudocode?.length ?? 0); i += 1) {
            expect(lines.has(i), `pseudocode line ${i} is never shown`).toBe(true);
        }
    });

    it("terminates", () => {
        expect(collect().length).toBeLessThan(2000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("returns the optimal MST weight", () => {
        const input = drt.defaultInput as Input;
        const last = collect().at(-1);
        expect(last?.meta.mstWeight).toBe(kruskalWeight(input));
        expect(last?.meta.mstEdges).toBe(input.vertices.length - 1);
    });

    it("stays optimal for many seeds", () => {
        const input = drt.defaultInput as Input;
        for (const seed of [1, 2, 3, 7, 42, 99, 2024]) {
            const last = collect({ ...input, seed }).at(-1);
            expect(last?.meta.mstWeight).toBe(kruskalWeight(input));
        }
    });

    it("handles a graph that is already a tree", () => {
        const input: Input = {
            vertices: ["A", "B", "C", "D"],
            edges: [
                ["A", "B", 3],
                ["B", "C", 1],
                ["C", "D", 2],
            ],
        };
        expect(collect(input).at(-1)?.meta.mstWeight).toBe(6);
    });
});
