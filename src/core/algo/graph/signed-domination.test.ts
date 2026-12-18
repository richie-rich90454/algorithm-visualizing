/**
 * signed-domination.test.ts - Brute-force oracle, witness validation, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./signed-domination";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function setup(adjacency: Adjacency): { labels: string[]; closed: Map<string, string[]> } {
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
    const closed = new Map(
        labels.map((label) => [label, [label, ...(neighbors.get(label) ?? [])].sort()]),
    );
    return { labels, closed };
}

function bruteForce(adjacency: Adjacency): number {
    const { labels, closed } = setup(adjacency);
    let best = Infinity;
    for (let mask = 0; mask < 1 << labels.length; mask += 1) {
        const signs = new Map(labels.map((label, i) => [label, (mask & (1 << i)) !== 0 ? 1 : -1]));
        const valid = labels.every(
            (label) =>
                (closed.get(label) ?? []).reduce((sum, v) => sum + (signs.get(v) ?? 0), 0) >= 1,
        );
        if (valid) {
            best = Math.min(
                best,
                [...signs.values()].reduce((sum, value) => sum + value, 0),
            );
        }
    }
    return best;
}

function isValidWitness(
    adjacency: Adjacency,
    signs: Record<string, number>,
    weight: number,
): boolean {
    const { labels, closed } = setup(adjacency);
    if (Object.values(signs).reduce((sum, value) => sum + value, 0) !== weight) return false;
    return labels.every(
        (label) => (closed.get(label) ?? []).reduce((sum, v) => sum + (signs[v] ?? 0), 0) >= 1,
    );
}

describe("Signed Domination Number", () => {
    it("matches brute force on several graphs", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { adjacency: Adjacency }).adjacency,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
        ];
        for (const adjacency of graphs) {
            const frames = collect({ adjacency });
            const last = frames.at(-1)!;
            const weight = last.meta["bestWeight"] as number;
            expect(weight).toBe(bruteForce(adjacency));
            expect(
                isValidWitness(adjacency, last.meta["bestSigns"] as Record<string, number>, weight),
            ).toBe(true);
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
