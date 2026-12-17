/**
 * harmonious-coloring.test.ts - Independent exhaustive coloring oracle,
 * frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./harmonious-coloring";

type Adj = Record<string, string[]>;

function collect(input: unknown) {
    return [...mod.run(input)];
}

function edgeList(adjacency: Adj): Array<[string, string]> {
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) continue;
            const key = u < v ? `${u}-${v}` : `${v}-${u}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push([u, v]);
        }
    }
    return edges;
}

/** Independent oracle: try every color assignment for each k. */
function bruteForce(adjacency: Adj): number {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const edges = edgeList(adjacency);
    if (labels.length === 0) return 0;
    for (let k = 1; k <= labels.length; k += 1) {
        const color = new Map<string, number>();
        const total = k ** labels.length;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            for (const label of labels) {
                color.set(label, rest % k);
                rest = Math.floor(rest / k);
            }
            const pairs = new Set<string>();
            let valid = true;
            for (const [u, v] of edges) {
                const a = color.get(u) as number;
                const b = color.get(v) as number;
                if (a === b) {
                    valid = false;
                    break;
                }
                const pair = a < b ? `${a}-${b}` : `${b}-${a}`;
                if (pairs.has(pair)) {
                    valid = false;
                    break;
                }
                pairs.add(pair);
            }
            if (valid) return k;
        }
    }
    return labels.length;
}

describe("HarmoniousColoring", () => {
    it("matches the exhaustive oracle on several graphs", () => {
        const graphs: Adj[] = [
            { A: ["B"], B: ["A"], C: ["D"], D: ["C"], E: ["F"], F: ["E"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B"], B: ["A", "C"], C: ["B"] },
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
        ];
        for (const graph of graphs) {
            expect(collect({ graph }).at(-1)?.meta["best"]).toBe(bruteForce(graph));
        }
    });

    it("reports the textbook values for a matching, a complete graph, and a path", () => {
        const matching: Adj = { A: ["B"], B: ["A"], C: ["D"], D: ["C"], E: ["F"], F: ["E"] };
        expect(collect({ graph: matching }).at(-1)?.meta["best"]).toBe(3);

        const k4: Adj = {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
        };
        expect(collect({ graph: k4 }).at(-1)?.meta["best"]).toBe(4);

        const path: Adj = { A: ["B"], B: ["A", "C"], C: ["B"] };
        expect(collect({ graph: path }).at(-1)?.meta["best"]).toBe(3);
    });

    it("emits well-formed graph frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
