/**
 * packing-coloring.test.ts – Brute-force packing chromatic number oracle,
 * witness validation, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./packing-coloring";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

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

function distances(adjacency: Adj): Map<string, Map<string, number>> {
    const out = new Map<string, Map<string, number>>();
    for (const source of Object.keys(adjacency)) {
        const dist = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adjacency[u] ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) ?? 0) + 1);
                    queue.push(v);
                }
            }
        }
        out.set(source, dist);
    }
    return out;
}

function isValid(adjacency: Adj, coloring: Record<string, number>): boolean {
    const dist = distances(adjacency);
    const ids = Object.keys(adjacency);
    for (let a = 0; a < ids.length; a += 1) {
        for (let b = a + 1; b < ids.length; b += 1) {
            const u = ids[a] as string;
            const v = ids[b] as string;
            const color = coloring[u];
            if (color === undefined || color !== coloring[v]) continue;
            const d = dist.get(u)?.get(v) ?? Number.POSITIVE_INFINITY;
            if (d <= (color as number)) return false;
        }
    }
    return true;
}

/** Independent oracle: smallest k by enumerating every k-coloring. */
function bruteForcePackingNumber(adjacency: Adj): number {
    const ids = Object.keys(adjacency).sort();
    const n = ids.length;
    for (let k = 1; k <= n; k += 1) {
        const total = k ** n;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            const coloring: Record<string, number> = {};
            for (const id of ids) {
                coloring[id] = (rest % k) + 1;
                rest = Math.floor(rest / k);
            }
            if (isValid(adjacency, coloring)) return k;
        }
    }
    return n;
}

describe("Packing Coloring", () => {
    it("matches the brute-force packing chromatic number", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] },
            { O: ["X", "Y", "Z"], X: ["O"], Y: ["O"], Z: ["O"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
        ];
        for (const graph of graphs) {
            const frames = [...mod.run({ graph, maxColor: Object.keys(graph).length + 2 })];
            checkFrames(frames);
            const last = frames[frames.length - 1]?.meta;
            const expected = bruteForcePackingNumber(graph);
            expect(last?.["packingChromaticNumber"]).toBe(expected);
            const witness = last?.["coloring"] as Record<string, number>;
            expect(isValid(graph, witness)).toBe(true);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first.map((frame) => frame.meta))).toBe(
            JSON.stringify(second.map((frame) => frame.meta)),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
