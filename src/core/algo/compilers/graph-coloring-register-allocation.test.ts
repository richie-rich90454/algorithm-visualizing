/**
 * graph-coloring-register-allocation.test.ts - Brute-force minimum-spill oracle,
 * coloring validity, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./graph-coloring-register-allocation";
import type { VisualFrame } from "@/types";

interface Graph {
    k: number;
    edges: Array<[string, string]>;
}

const input = mod.defaultInput as Graph;
const nodes = [...new Set(input.edges.flat())].sort();

function parseColors(meta: Record<string, unknown> | undefined): Map<string, number> {
    return new Map(
        ((meta?.["colors"] as string[] | undefined) ?? []).map((entry) => {
            const [v, c] = entry.split("=");
            return [v as string, Number(c)] as const;
        }),
    );
}

/** Exhaustive search for a coloring with the fewest spilled vertices. */
function minimumSpills(graph: Graph): number {
    const all = [...new Set(graph.edges.flat())].sort();
    const assignment = new Map<string, number>();
    let best = Number.POSITIVE_INFINITY;
    const recurse = (index: number): void => {
        if (index === all.length) {
            let spills = 0;
            for (const v of all) if (assignment.get(v) === -1) spills += 1;
            if (spills >= best) return;
            for (const [u, v] of graph.edges) {
                const cu = assignment.get(u);
                const cv = assignment.get(v);
                if (cu !== -1 && cv !== -1 && cu === cv) return;
            }
            best = spills;
            return;
        }
        const v = all[index] as string;
        for (let color = -1; color < graph.k; color += 1) {
            assignment.set(v, color);
            recurse(index + 1);
        }
        assignment.delete(v);
    };
    recurse(0);
    return best;
}

function checkColoring(graph: Graph, frames: VisualFrame[]): { spills: number } {
    const final = frames.at(-1);
    const colors = parseColors(final?.meta as Record<string, unknown> | undefined);
    const spilled = new Set(final?.meta["spilled"] as string[]);
    for (const [v, color] of colors) {
        expect(color).toBeGreaterThanOrEqual(0);
        expect(color).toBeLessThan(graph.k);
        expect(spilled.has(v)).toBe(false);
    }
    for (const [u, v] of graph.edges) {
        if (colors.has(u) && colors.has(v)) {
            expect(colors.get(u)).not.toBe(colors.get(v));
        }
    }
    const all = new Set([...graph.edges.flat()]);
    for (const v of all) {
        expect(colors.has(v) || spilled.has(v)).toBe(true);
    }
    return { spills: spilled.size };
}

function drain(graph: Graph = input): VisualFrame[] {
    return [...mod.run(graph)];
}

describe("Graph-coloring register allocation", () => {
    it("finds the minimum number of spills on the default clique plus tail", () => {
        const frames = drain();
        const { spills } = checkColoring(input, frames);
        expect(spills).toBe(minimumSpills(input));
        expect(spills).toBe(1);
    });

    it("needs no spill when a valid 3-coloring exists", () => {
        const graph: Graph = {
            k: 3,
            edges: [
                ["a", "b"],
                ["b", "c"],
                ["a", "c"],
                ["d", "a"],
                ["d", "b"],
            ],
        };
        const frames = drain(graph);
        const { spills } = checkColoring(graph, frames);
        expect(spills).toBe(minimumSpills(graph));
        expect(spills).toBe(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(nodes.length);
            expect(frame.edges.length).toBe(input.edges.length);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
            for (const edge of frame.edges) {
                expect(frame.entities.some((e) => e.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((e) => e.id === edge.targetId)).toBe(true);
            }
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
