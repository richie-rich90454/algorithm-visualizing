/**
 * independent-domination.test.ts - Brute-force oracle, witness validation,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./independent-domination";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function normalize(adjacency: Adjacency): {
    labels: string[];
    neighbors: Map<string, Set<string>>;
} {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat().map(String)]),
    ].sort();
    const neighbors = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const target of targets) {
            neighbors.get(from)?.add(target);
            neighbors.get(target)?.add(from);
        }
    }
    return { labels, neighbors };
}

function bruteForce(adjacency: Adjacency): number {
    const { labels, neighbors } = normalize(adjacency);
    let best = Infinity;
    for (let mask = 0; mask < 1 << labels.length; mask += 1) {
        const subset = labels.filter((_, i) => (mask & (1 << i)) !== 0);
        const inSubset = new Set(subset);
        const independent = subset.every((v) =>
            [...(neighbors.get(v) ?? [])].every((u) => !inSubset.has(u)),
        );
        if (!independent) continue;
        const dominating = labels.every(
            (v) => inSubset.has(v) || [...(neighbors.get(v) ?? [])].some((u) => inSubset.has(u)),
        );
        if (dominating) best = Math.min(best, subset.length);
    }
    return best;
}

function isValidWitness(adjacency: Adjacency, set: string[]): boolean {
    const { labels, neighbors } = normalize(adjacency);
    const chosen = new Set(set);
    if (set.length !== chosen.size) return false;
    for (const v of set) {
        for (const u of neighbors.get(v) ?? []) {
            if (chosen.has(u)) return false;
        }
    }
    return labels.every(
        (v) => chosen.has(v) || [...(neighbors.get(v) ?? [])].some((u) => chosen.has(u)),
    );
}

describe("Independent Domination Number", () => {
    it("matches brute force on several graphs", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { adjacency: Adjacency }).adjacency,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: [], B: [], C: [] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
        ];
        for (const adjacency of graphs) {
            const frames = collect({ adjacency });
            const last = frames.at(-1)!;
            expect(last.meta["bestSize"]).toBe(bruteForce(adjacency));
            expect(isValidWitness(adjacency, last.meta["best"] as string[])).toBe(true);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
