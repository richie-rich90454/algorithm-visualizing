/**
 * linear-rank-width-exact.test.ts - Independent permutation oracle, witness
 * ordering validation, frame shape, pseudocode coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./linear-rank-width-exact";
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

function boolRank(rows: boolean[][]): number {
    const matrix = rows.map((row) => row.slice());
    const height = matrix.length;
    const width = matrix[0]?.length ?? 0;
    let rank = 0;
    for (let col = 0; col < width && rank < height; col += 1) {
        let pivot = -1;
        for (let row = rank; row < height; row += 1) {
            if (matrix[row]?.[col]) {
                pivot = row;
                break;
            }
        }
        if (pivot < 0) continue;
        [matrix[rank], matrix[pivot]] = [matrix[pivot] as boolean[], matrix[rank] as boolean[]];
        for (let row = 0; row < height; row += 1) {
            if (row !== rank && matrix[row]?.[col]) {
                for (let c = 0; c < width; c += 1) {
                    (matrix[row] as boolean[])[c] =
                        (matrix[row]?.[c] ?? false) !== (matrix[rank]?.[c] ?? false);
                }
            }
        }
        rank += 1;
    }
    return rank;
}

function orderingWidth(matrix: boolean[][], order: number[]): number {
    let worst = 0;
    for (let cut = 1; cut < order.length; cut += 1) {
        const left = order.slice(0, cut);
        const right = order.slice(cut);
        const rows = left.map((u) => right.map((v) => (matrix[u] as boolean[])[v] ?? false));
        worst = Math.max(worst, boolRank(rows));
    }
    return worst;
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

function bruteForce(adjacency: Adjacency): number {
    const { labels, matrix } = setup(adjacency);
    let best = Infinity;
    for (const order of permutations(labels.map((_, i) => i))) {
        best = Math.min(best, orderingWidth(matrix, order));
    }
    return best;
}

describe("Linear Rank-Width (Exact)", () => {
    it("matches the permutation oracle on several graphs", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { adjacency: Adjacency }).adjacency,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C", "D", "E"], B: ["A"], C: ["A"], D: ["A"], E: ["A"] },
            { A: [], B: [], C: [], D: [] },
        ];
        for (const adjacency of graphs) {
            const frames = collect({ adjacency });
            const last = frames.at(-1)!;
            expect(last.meta["width"]).toBe(bruteForce(adjacency));
            const { labels, matrix } = setup(adjacency);
            const ordering = (last.meta["ordering"] as string[]).map((label) =>
                labels.indexOf(label),
            );
            expect([...ordering].sort((a, b) => a - b)).toEqual(labels.map((_, i) => i));
            expect(orderingWidth(matrix, ordering)).toBe(last.meta["width"]);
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
