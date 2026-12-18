/**
 * threshold-graph-recognition.test.ts – Verdict compared with a brute-force
 * forbidden-induced-subgraph check on small graphs.
 */

import { describe, expect, it } from "vitest";
import mod from "./threshold-graph-recognition";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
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
}

function symmetrize(adjacency: Adj): Map<string, Set<string>> {
    const result = new Map<string, Set<string>>();
    for (const [a, list] of Object.entries(adjacency)) {
        if (!result.has(a)) result.set(a, new Set());
        for (const b of list) {
            if (!result.has(b)) result.set(b, new Set());
            result.get(a)?.add(b);
            result.get(b)?.add(a);
        }
    }
    return result;
}

/** Threshold graphs are exactly the P4-, C4-, and 2K2-free graphs. */
function isThresholdBrute(adjacency: Adj): boolean {
    const adj = symmetrize(adjacency);
    const vertices = [...adj.keys()];
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            for (let k = j + 1; k < vertices.length; k += 1) {
                for (let l = k + 1; l < vertices.length; l += 1) {
                    const subset = [vertices[i], vertices[j], vertices[k], vertices[l]] as string[];
                    const has = (a: string, b: string): boolean => adj.get(a)?.has(b) ?? false;
                    let edgeCount = 0;
                    for (let x = 0; x < 4; x += 1) {
                        for (let y = x + 1; y < 4; y += 1) {
                            if (has(subset[x] as string, subset[y] as string)) edgeCount += 1;
                        }
                    }
                    const degree = subset.map(
                        (v) => subset.filter((w) => w !== v && has(v, w)).length,
                    );
                    const sorted = [...degree].sort();
                    const isC4 = edgeCount === 4 && sorted.every((d) => d === 2);
                    const isP4 = edgeCount === 3 && sorted.join(",") === "1,1,2,2";
                    const is2K2 = edgeCount === 2 && sorted.join(",") === "1,1,1,1";
                    if (isC4 || isP4 || is2K2) return false;
                }
            }
        }
    }
    return true;
}

function randomGraph(seed: number, n: number, probability: number): Adj {
    let state = seed >>> 0;
    const next = (): number => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const adjacency: Adj = Object.fromEntries(
        labels.map((label) => [label, []] as [string, string[]]),
    );
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if (next() < probability) {
                const a = labels[i] as string;
                const b = labels[j] as string;
                adjacency[a]?.push(b);
                adjacency[b]?.push(a);
            }
        }
    }
    return adjacency;
}

function verdict(adjacency: Adj): boolean {
    const frames = [...mod.run({ adjacency })];
    checkFrames(frames);
    return frames[frames.length - 1]?.meta["threshold"] === true;
}

describe("Threshold Graph Recognition", () => {
    it("accepts threshold graphs and rejects the forbidden induced subgraphs", () => {
        expect(verdict({ A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] })).toBe(true);
        expect(
            verdict({
                A: ["B", "C", "D"],
                B: ["A", "C", "D"],
                C: ["A", "B", "D"],
                D: ["A", "B", "C"],
            }),
        ).toBe(true);
        expect(verdict({ A: [], B: [], C: [] })).toBe(true);
        expect(verdict({ A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] })).toBe(false);
        expect(verdict({ A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] })).toBe(false);
        expect(verdict({ A: ["B"], B: ["A"], C: ["D"], D: ["C"] })).toBe(false);
    });

    it("agrees with brute force on random small graphs", () => {
        for (let seed = 1; seed <= 40; seed += 1) {
            const n = 4 + (seed % 3);
            const adjacency = randomGraph(seed, n, 0.3 + (seed % 4) * 0.15);
            expect(verdict(adjacency)).toBe(isThresholdBrute(adjacency));
        }
    });

    it("reports the default graph as non-threshold with a partial sequence", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["threshold"]).toBe(false);
        expect((meta?.["creationSequence"] as number[]).length).toBeGreaterThan(0);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
