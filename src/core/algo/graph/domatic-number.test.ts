/**
 * domatic-number.test.ts - Independent exhaustive color-assignment oracle,
 * frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./domatic-number";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function normalize(adjacency: Adj): Map<string, Set<string>> {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const closed = new Map(labels.map((label) => [label, new Set<string>([label])]));
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) continue;
            closed.get(u)?.add(v);
            closed.get(v)?.add(u);
        }
    }
    return closed;
}

/** Independent oracle: try every assignment of vertices to at most n colors. */
function bruteForce(adjacency: Adj): number {
    const closed = normalize(adjacency);
    const labels = [...closed.keys()];
    const n = labels.length;
    if (n === 0) return 0;
    let best = 0;
    const total = n ** n;
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        const color = new Map<string, number>();
        for (const label of labels) {
            color.set(label, rest % n);
            rest = Math.floor(rest / n);
        }
        const classes = new Map<number, string[]>();
        for (const label of labels) {
            const c = color.get(label) as number;
            classes.set(c, [...(classes.get(c) ?? []), label]);
        }
        let count = 0;
        let valid = true;
        for (const members of classes.values()) {
            const block = new Set(members);
            const dominates = labels.every((v) =>
                [...(closed.get(v) ?? [])].some((w) => block.has(w)),
            );
            if (!dominates) {
                valid = false;
                break;
            }
            count += 1;
        }
        if (valid && count > best) best = count;
    }
    return best;
}

describe("DomaticNumber", () => {
    it("matches the exhaustive oracle on several graphs", () => {
        const graphs: Adj[] = [
            {
                A: ["B", "F"],
                B: ["A", "C"],
                C: ["B", "D"],
                D: ["C", "E"],
                E: ["D", "F"],
                F: ["E", "A"],
            },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { S: ["L1", "L2", "L3"], L1: ["S"], L2: ["S"], L3: ["S"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B"], B: ["A"], C: ["D"], D: ["C"] },
        ];
        for (const graph of graphs) {
            expect(collect({ graph }).at(-1)?.meta["best"]).toBe(bruteForce(graph));
        }
    });

    it("reports the textbook values for a complete graph, a cycle, and a star", () => {
        const k4: Adj = {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
        };
        expect(collect({ graph: k4 }).at(-1)?.meta["best"]).toBe(4);

        const c6: Adj = {
            A: ["B", "F"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "F"],
            F: ["E", "A"],
        };
        expect(collect({ graph: c6 }).at(-1)?.meta["best"]).toBe(3);

        const star: Adj = { S: ["L1", "L2", "L3"], L1: ["S"], L2: ["S"], L3: ["S"] };
        expect(collect({ graph: star }).at(-1)?.meta["best"]).toBe(2);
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
