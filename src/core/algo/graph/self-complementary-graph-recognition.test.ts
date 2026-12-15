/**
 * self-complementary-graph-recognition.test.ts - Independent permutation
 * oracle, witness validation, frame shape, pseudocode coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./self-complementary-graph-recognition";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function setup(adjacency: Adjacency): { labels: string[]; matrix: boolean[][] } {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat().map(String)]),
    ].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const matrix = labels.map(() => labels.map(() => false));
    for (const [from, targets] of Object.entries(adjacency)) {
        const a = index.get(from);
        if (a === undefined) continue;
        for (const target of targets) {
            const b = index.get(String(target));
            if (b === undefined || a === b) continue;
            (matrix[a] as boolean[])[b] = true;
            (matrix[b] as boolean[])[a] = true;
        }
    }
    return { labels, matrix };
}

function permutations(values: number[]): number[][] {
    if (values.length <= 1) return [values.slice()];
    const out: number[][] = [];
    values.forEach((value, i) => {
        const rest = [...values.slice(0, i), ...values.slice(i + 1)];
        for (const tail of permutations(rest)) out.push([value, ...tail]);
    });
    return out;
}

function isSelfComplementary(adjacency: Adjacency): boolean {
    const { labels, matrix } = setup(adjacency);
    const n = labels.length;
    for (const perm of permutations(labels.map((_, i) => i))) {
        let ok = true;
        for (let i = 0; i < n && ok; i += 1) {
            for (let j = i + 1; j < n && ok; j += 1) {
                const before = (matrix[i] as boolean[])[j] ?? false;
                const after = (matrix[perm[i] as number] as boolean[])[perm[j] as number] ?? false;
                if (before === after) ok = false;
            }
        }
        if (ok) return true;
    }
    return false;
}

function isValidWitness(adjacency: Adjacency, mapping: string[]): boolean {
    const { labels, matrix } = setup(adjacency);
    const image = new Map<string, string>();
    for (const entry of mapping) {
        const [from, to] = entry.split("->");
        if (from === undefined || to === undefined) return false;
        image.set(from, to);
    }
    if (image.size !== labels.length) return false;
    if (new Set(image.values()).size !== labels.length) return false;
    for (let i = 0; i < labels.length; i += 1) {
        for (let j = i + 1; j < labels.length; j += 1) {
            const a = labels[i] as string;
            const b = labels[j] as string;
            const before = (matrix[i] as boolean[])[j] ?? false;
            const after =
                (matrix[labels.indexOf(image.get(a) as string)] as boolean[])[
                    labels.indexOf(image.get(b) as string)
                ] ?? false;
            if (before === after) return false;
        }
    }
    return true;
}

describe("Self-Complementary Graph Recognition", () => {
    it("matches a permutation oracle on several graphs", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { adjacency: Adjacency }).adjacency,
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: [], B: [], C: [], D: [] },
        ];
        for (const adjacency of graphs) {
            const last = collect({ adjacency }).at(-1)!;
            const expected = isSelfComplementary(adjacency);
            expect(last.meta["result"]).toBe(expected);
            if (expected) {
                expect(isValidWitness(adjacency, last.meta["mapping"] as string[])).toBe(true);
            }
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
