/**
 * brown-clustering.test.ts - Independent greedy mutual-information oracle,
 * nonnegative losses, merge-tree shape, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./brown-clustering";
import type { VisualFrame } from "@/types";

interface Input {
    sentences: string[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface OracleResult {
    merges: string[];
    finalMutual: number;
    finalCluster: string;
}

/** Independent implementation over plain arrays of member lists. */
function oracle({ sentences }: Input): OracleResult {
    const tokens = sentences.map((text) => text.toLowerCase().match(/[a-z0-9']+/g) ?? []);
    const vocabulary = [...new Set(tokens.flat())].sort().slice(0, 6);
    const index = new Map(vocabulary.map((word, position) => [word, position]));
    const counts = Array.from({ length: vocabulary.length }, () => new Array<number>(vocabulary.length).fill(0));
    for (const words of tokens) {
        for (let p = 0; p + 1 < words.length; p += 1) {
            const u = index.get(words[p] as string);
            const v = index.get(words[p + 1] as string);
            if (u !== undefined && v !== undefined) counts[u]![v] = (counts[u]![v] as number) + 1;
        }
    }

    const key = (cluster: string[]): string => [...cluster].sort().join("+");

    const mutual = (clusters: string[][]): number => {
        const k = clusters.length;
        const pairs: Array<[number, number, number]> = [];
        for (let i = 0; i < k; i += 1) {
            for (let j = 0; j < k; j += 1) {
                let sum = 0;
                for (const u of clusters[i]!) for (const v of clusters[j]!) sum += counts[index.get(u) as number]![index.get(v) as number]!;
                if (sum > 0) pairs.push([i, j, sum]);
            }
        }
        const total = pairs.reduce((sum, [, , c]) => sum + c, 0);
        if (total === 0) return 0;
        const rows = new Array<number>(k).fill(0);
        const cols = new Array<number>(k).fill(0);
        for (const [i, j, c] of pairs) {
            rows[i] = (rows[i] as number) + c;
            cols[j] = (cols[j] as number) + c;
        }
        let result = 0;
        for (const [i, j, c] of pairs) {
            const p = c / total;
            const pi = (rows[i] as number) / total;
            const pj = (cols[j] as number) / total;
            if (pi > 0 && pj > 0) result += p * Math.log2(p / (pi * pj));
        }
        return result;
    };

    let clusters: string[][] = vocabulary.map((word) => [word]);
    let current = mutual(clusters);
    const merges: string[] = [];
    while (clusters.length > 1) {
        let best: { i: number; j: number; loss: number; key: string; after: number; merged: string[] } | null = null;
        for (let i = 0; i < clusters.length; i += 1) {
            for (let j = i + 1; j < clusters.length; j += 1) {
                const merged = [...clusters[i]!, ...clusters[j]!].sort();
                const next = clusters
                    .filter((_cluster, position) => position !== i && position !== j)
                    .concat([merged])
                    .sort((x, y) => key(x).localeCompare(key(y)));
                const after = mutual(next);
                const loss = Math.max(0, current - after);
                const pairKey = `${key(clusters[i]!)}|${key(clusters[j]!)}`;
                if (!best || loss < best.loss - 1e-12 || (Math.abs(loss - best.loss) <= 1e-12 && pairKey < best.key)) {
                    best = { i, j, loss, key: pairKey, after, merged };
                }
            }
        }
        if (!best) break;
        merges.push([key(clusters[best.i]!), key(clusters[best.j]!)].sort().join("+"));
        clusters = clusters
            .filter((_cluster, position) => position !== best!.i && position !== best!.j)
            .concat([best.merged])
            .sort((x, y) => key(x).localeCompare(key(y)));
        current = best.after;
    }
    return { merges, finalMutual: current, finalCluster: clusters[0] ? key(clusters[0]) : "" };
}

describe("Brown clustering", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent merge sequence, mutual information, and cluster", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["merges"]).toEqual(expected.merges);
        expect(Number(last.meta["finalMutualInformation"])).toBeCloseTo(expected.finalMutual, 6);
        expect((last.meta["finalClusters"] as string[])[0]).toBe(expected.finalCluster);
    });

    it("never records a negative loss and never increases MI", () => {
        const frames = collect();
        let previous = Number.POSITIVE_INFINITY;
        for (const frame of frames) {
            const mi = Number(frame.meta["mutualInformation"]);
            expect(mi).toBeLessThanOrEqual(previous + 1e-9);
            previous = mi;
        }
        for (const loss of frames.at(-1)!.meta["losses"] as number[]) expect(loss).toBeGreaterThanOrEqual(0);
    });

    it("builds a binary merge tree over the vocabulary", () => {
        const last = collect().at(-1)!;
        const vocabulary = last.meta["vocabulary"] as string[];
        const ids = new Set(last.entities.map((entity) => entity.id));
        const leaves = last.entities.filter((entity) => entity.metadata["kind"] === "word");
        const merges = last.entities.filter((entity) => entity.metadata["kind"] === "merge");
        expect(leaves).toHaveLength(vocabulary.length);
        expect(merges).toHaveLength(vocabulary.length - 1);
        const roots = last.entities.filter((entity) => entity.metadata["parentId"] === "root");
        expect(roots).toHaveLength(1);
        for (const entity of last.entities) {
            if (entity.metadata["parentId"] === "root") continue;
            expect(ids.has(entity.metadata["parentId"] as string)).toBe(true);
        }
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
