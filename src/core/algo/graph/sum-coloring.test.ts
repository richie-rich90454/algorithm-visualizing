/**
 * sum-coloring.test.ts - Brute-force chromatic-sum oracle, witness validation,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sum-coloring";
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
    const n = labels.length;
    let best = Infinity;
    const assignment: number[] = new Array(n).fill(0);
    const search = (index: number, partial: number): void => {
        if (partial >= best) return;
        if (index === n) {
            best = partial;
            return;
        }
        for (let color = 1; color <= n; color += 1) {
            let proper = true;
            for (const other of neighbors.get(labels[index] as string) ?? []) {
                const j = labels.indexOf(other);
                if (j < index && assignment[j] === color) {
                    proper = false;
                    break;
                }
            }
            if (!proper) continue;
            assignment[index] = color;
            search(index + 1, partial + color);
            assignment[index] = 0;
        }
    };
    search(0, 0);
    return best;
}

function isValidWitness(
    adjacency: Adjacency,
    coloring: Record<string, number>,
    sum: number,
): boolean {
    const { labels, neighbors } = normalize(adjacency);
    if (labels.some((label) => (coloring[label] ?? 0) < 1)) return false;
    if (labels.reduce((total, label) => total + (coloring[label] ?? 0), 0) !== sum) return false;
    return labels.every((label) =>
        [...(neighbors.get(label) ?? [])].every((other) => coloring[other] !== coloring[label]),
    );
}

describe("Sum Coloring", () => {
    it("matches brute force on several graphs", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { adjacency: Adjacency }).adjacency,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: [], B: [], C: [] },
        ];
        for (const adjacency of graphs) {
            const frames = collect({ adjacency });
            const last = frames.at(-1)!;
            const sum = last.meta["bestSum"] as number;
            expect(sum).toBe(bruteForce(adjacency));
            expect(
                isValidWitness(
                    adjacency,
                    last.meta["bestAssignment"] as Record<string, number>,
                    sum,
                ),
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
