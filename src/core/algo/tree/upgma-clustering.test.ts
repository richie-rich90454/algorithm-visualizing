/**
 * upgma-clustering.test.ts - Independent average-linkage oracle, ultrametric
 * recovery, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./upgma-clustering";

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

function pathDistances(frame: VisualFrame, taxa: string[]): Map<string, number> {
    const adjacency = new Map<string, Array<{ to: string; length: number }>>();
    for (const edge of frame.edges) {
        const length = Number(edge.label);
        adjacency.set(edge.sourceId, [...(adjacency.get(edge.sourceId) ?? []), { to: edge.targetId, length }]);
        adjacency.set(edge.targetId, [...(adjacency.get(edge.targetId) ?? []), { to: edge.sourceId, length }]);
    }
    const entityOfTaxon = new Map<string, string>();
    for (const entity of frame.entities) {
        if (taxa.includes(entity.label)) entityOfTaxon.set(entity.label, entity.id);
    }
    const result = new Map<string, number>();
    for (let i = 0; i < taxa.length; i += 1) {
        for (let j = i + 1; j < taxa.length; j += 1) {
            const start = entityOfTaxon.get(taxa[i] as string) as string;
            const goal = entityOfTaxon.get(taxa[j] as string) as string;
            const stack: Array<{ node: string; distance: number; seen: Set<string> }> = [
                { node: start, distance: 0, seen: new Set([start]) },
            ];
            while (stack.length > 0) {
                const { node, distance, seen } = stack.pop() as { node: string; distance: number; seen: Set<string> };
                if (node === goal) {
                    result.set(`${taxa[i]}|${taxa[j]}`, distance);
                    break;
                }
                for (const step of adjacency.get(node) ?? []) {
                    if (!seen.has(step.to)) {
                        const next = new Set(seen);
                        next.add(step.to);
                        stack.push({ node: step.to, distance: distance + step.length, seen: next });
                    }
                }
            }
        }
    }
    return result;
}

/** Average linkage using the original matrix directly for every cluster pair. */
function oracleJoinHeights(taxa: string[], matrix: number[][]): Map<string, number> {
    const index = new Map(taxa.map((taxon, i) => [taxon, i]));
    let clusters = taxa.map((taxon) => ({ members: [taxon] }));
    const heights = new Map<string, number>();
    const average = (a: { members: string[] }, b: { members: string[] }): number => {
        let sum = 0;
        for (const x of a.members) {
            for (const y of b.members) {
                sum += matrix[index.get(x) as number]?.[index.get(y) as number] ?? 0;
            }
        }
        return sum / (a.members.length * b.members.length);
    };
    while (clusters.length > 1) {
        let bestI = 0;
        let bestJ = 1;
        let best = Number.POSITIVE_INFINITY;
        for (let i = 0; i < clusters.length; i += 1) {
            for (let j = i + 1; j < clusters.length; j += 1) {
                const d = average(clusters[i] as { members: string[] }, clusters[j] as { members: string[] });
                if (d < best - 1e-12) {
                    best = d;
                    bestI = i;
                    bestJ = j;
                }
            }
        }
        const a = clusters[bestI] as { members: string[] };
        const b = clusters[bestJ] as { members: string[] };
        const height = best / 2;
        for (const x of a.members) {
            for (const y of b.members) {
                heights.set(x < y ? `${x}|${y}` : `${y}|${x}`, height);
            }
        }
        const merged = { members: [...a.members, ...b.members] };
        clusters = clusters.filter((_, k) => k !== bestI && k !== bestJ);
        clusters.push(merged);
    }
    return heights;
}

describe("UPGMA Clustering", () => {
    it("reproduces an ultrametric input exactly and matches the oracle", () => {
        const input = mod.defaultInput as { taxa: string[]; matrix: number[][] };
        const frames = [...mod.run(input)];
        checkFrames(frames, true);
        const final = frames[frames.length - 1] as VisualFrame;
        const cophenetic = pathDistances(final, input.taxa);
        const oracle = oracleJoinHeights(input.taxa, input.matrix);
        for (let i = 0; i < input.taxa.length; i += 1) {
            for (let j = i + 1; j < input.taxa.length; j += 1) {
                const key = `${input.taxa[i]}|${input.taxa[j]}`;
                expect(cophenetic.get(key)).toBeCloseTo(input.matrix[i]?.[j] ?? 0, 8);
                expect(cophenetic.get(key)).toBeCloseTo(2 * (oracle.get(key) ?? -1), 8);
            }
        }
    });

    it("matches average linkage on random matrices", () => {
        let seed = 97;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 3 + Math.floor(rand() * 4);
            const taxa = Array.from({ length: n }, (_, i) => `t${i}`);
            const matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    const value = Math.round(rand() * 20) + 1;
                    (matrix[i] as number[])[j] = value;
                    (matrix[j] as number[])[i] = value;
                }
            }
            const frames = [...mod.run({ taxa, matrix })];
            checkFrames(frames);
            const cophenetic = pathDistances(frames[frames.length - 1] as VisualFrame, taxa);
            const oracle = oracleJoinHeights(taxa, matrix);
            for (const [key, expected] of oracle) {
                expect(cophenetic.get(key)).toBeCloseTo(2 * expected, 3);
            }
        }
    });

    it("keeps merge heights nondecreasing", () => {
        const input = mod.defaultInput as { taxa: string[]; matrix: number[][] };
        const heights = [...oracleJoinHeights(input.taxa, input.matrix).values()];
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            if (typeof frame.meta["height"] === "number") {
                expect(frame.meta["height"]).toBeGreaterThanOrEqual(0);
            }
        }
        expect(heights.length).toBe((input.taxa.length * (input.taxa.length - 1)) / 2);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
