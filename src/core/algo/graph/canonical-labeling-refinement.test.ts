/**
 * canonical-labeling-refinement.test.ts - checks for the IR canonical labeling.
 */

import { describe, expect, it } from "vitest";
import module from "./canonical-labeling-refinement";

interface Frame {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C"],
    C: ["A", "B", "D"],
    D: ["C", "E", "F"],
    E: ["D", "F"],
    F: ["D", "E"],
};

function frames(graph: Record<string, string[]> = GRAPH): Frame[] {
    return [...module.run({ graph })] as unknown as Frame[];
}

function lastFrame(graph: Record<string, string[]> = GRAPH): Frame {
    const all = frames(graph);
    return all[all.length - 1] as Frame;
}

function verticesOf(graph: Record<string, string[]>): string[] {
    return [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
}

function adjacencyOf(graph: Record<string, string[]>): Map<string, Set<string>> {
    const adjacency = new Map<string, Set<string>>();
    for (const v of verticesOf(graph)) {
        adjacency.set(v, new Set());
    }
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            adjacency.get(u)?.add(v);
            adjacency.get(v)?.add(u);
        }
    }
    return adjacency;
}

/** Independent oracle: rebuild the certificate from a reported vertex order. */
function certificateFromOrder(graph: Record<string, string[]>, order: string[]): string {
    const adjacency = adjacencyOf(graph);
    let bits = "";
    for (let i = 0; i < order.length; i += 1) {
        for (let j = i + 1; j < order.length; j += 1) {
            bits += adjacency.get(order[i] as string)?.has(order[j] as string) ? "1" : "0";
        }
    }
    return bits;
}

function relabel(
    graph: Record<string, string[]>,
    rename: Map<string, string>,
): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const [u, neighbors] of Object.entries(graph)) {
        out[rename.get(u) as string] = neighbors.map((v) => rename.get(v) as string);
    }
    return out;
}

describe("CanonicalLabeling", () => {
    it("reports a certificate that matches its own canonical order", () => {
        const last = lastFrame();
        const order = last.meta.order as string[];
        expect(certificateFromOrder(GRAPH, order)).toBe(last.meta.best);
        expect(last.meta.canonical).toBe(true);
    });

    it("is invariant under relabeling the input", () => {
        const sorted = verticesOf(GRAPH); // A B C D E F
        const variants: string[][] = [
            [...sorted].reverse(),
            ["B", "A", "C", "D", "E", "F"],
            ["A", "B", "C", "F", "E", "D"],
            ["D", "C", "B", "A", "F", "E"],
            ["F", "A", "E", "B", "D", "C"],
        ];
        for (let shift = 1; shift < sorted.length; shift += 1) {
            variants.push([...sorted.slice(shift), ...sorted.slice(0, shift)]);
        }
        const reference = lastFrame().meta.best;
        for (const variant of variants) {
            const rename = new Map(sorted.map((label, index) => [label, variant[index] as string]));
            expect(lastFrame(relabel(GRAPH, rename)).meta.best).toBe(reference);
        }
    });

    it("separates non-isomorphic graphs", () => {
        const cycle: Record<string, string[]> = {
            A: ["B", "F"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "F"],
            F: ["E", "A"],
        };
        expect(lastFrame().meta.best).not.toBe(lastFrame(cycle).meta.best);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
