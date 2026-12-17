/**
 * k-plex-enumeration.test.ts - Independent recursive subset oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./k-plex-enumeration";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function normalize(adjacency: Adj): Map<string, Set<string>> {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) continue;
            sets.get(u)?.add(v);
            sets.get(v)?.add(u);
        }
    }
    return sets;
}

/** Independent oracle: enumerate combinations recursively, then filter. */
function bruteForce(adjacency: Adj, k: number): string[] {
    const graph = normalize(adjacency);
    const labels = [...graph.keys()];
    const kept: string[][] = [];
    const choose = (start: number, set: string[]): void => {
        if (set.length > 0) {
            const threshold = set.length - k;
            const ok = set.every(
                (v) => set.filter((u) => u !== v && graph.get(v)?.has(u)).length >= threshold,
            );
            if (ok) kept.push([...set]);
        }
        for (let i = start; i < labels.length; i += 1) {
            set.push(labels[i] as string);
            choose(i + 1, set);
            set.pop();
        }
    };
    choose(0, []);
    const maximal = kept.filter(
        (set) =>
            !kept.some((other) => other.length > set.length && set.every((v) => other.includes(v))),
    );
    return maximal.map((set) => [...set].sort().join("")).sort();
}

describe("KPlexEnumeration", () => {
    it("matches the recursive oracle on several graphs and k values", () => {
        const cases: Array<[Adj, number]> = [
            [
                {
                    A: ["B", "C", "D", "E"],
                    B: ["A", "C", "D"],
                    C: ["A", "B", "D"],
                    D: ["A", "B", "C"],
                    E: ["A"],
                },
                2,
            ],
            [
                {
                    A: ["B", "C", "D", "E"],
                    B: ["A", "C", "D"],
                    C: ["A", "B", "D"],
                    D: ["A", "B", "C"],
                    E: ["A"],
                },
                1,
            ],
            [{ A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"], E: ["F"], F: ["E"] }, 2],
            [{ A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] }, 1],
            [{ A: ["B", "C", "D"], B: ["A", "C"], C: ["A", "B", "D"], D: ["A", "C"] }, 2],
        ];
        for (const [graph, k] of cases) {
            const last = collect({ graph, k }).at(-1) as VisualFrame;
            const reported = [...(last.meta["maximal"] as string[])].sort();
            expect(reported).toEqual(bruteForce(graph, k));
        }
    });

    it("reduces to maximal cliques when k = 1", () => {
        const graph: Adj = { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["C"] };
        const last = collect({ graph, k: 1 }).at(-1) as VisualFrame;
        expect([...(last.meta["maximal"] as string[])].sort()).toEqual(["ABC", "CD"]);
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
