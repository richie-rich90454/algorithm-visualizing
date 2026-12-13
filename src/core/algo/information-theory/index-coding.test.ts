/**
 * index-coding.test.ts - Independent graph construction, exact minimum clique
 * cover by bitmask DP, cover and decoding validity, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./index-coding";
import type { VisualFrame } from "@/types";

interface Input {
    knows: number[][];
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function adjacencyOf(knows: number[][]): number[][] {
    const n = knows.length;
    const sets = knows.map((list) => new Set(list));
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => j).filter(
            (j) => j !== i && sets[i]!.has(j) && sets[j]!.has(i),
        ),
    );
}

/** Exact minimum clique cover by subset DP over all cliques. */
function minimumCliqueCover(adjacency: number[][]): number {
    const n = adjacency.length;
    const size = 1 << n;
    const clique: boolean[] = new Array(size).fill(true);
    for (let mask = 1; mask < size; mask += 1) {
        const members = Array.from({ length: n }, (_, i) => i).filter((i) => mask & (1 << i));
        clique[mask] = members.every((i) => members.every((j) => i === j || adjacency[i]!.includes(j)));
    }
    const dp: number[] = new Array(size).fill(Number.POSITIVE_INFINITY);
    dp[0] = 0;
    for (let mask = 1; mask < size; mask += 1) {
        const low = mask & -mask;
        for (let sub = mask; sub > 0; sub = (sub - 1) & mask) {
            if ((sub & low) === 0 || !clique[sub]) continue;
            dp[mask] = Math.min(dp[mask]!, 1 + dp[mask ^ sub]!);
        }
    }
    return dp[size - 1]!;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities).toHaveLength(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.directed).toBe(false);
        }
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Index coding by clique cover", () => {
    it("partitions the messages into valid cliques", () => {
        const input = mod.defaultInput as Input;
        const adjacency = adjacencyOf(input.knows);
        const final = drain(input).at(-1)!;
        const cliques = final.meta["cliques"] as number[][];
        const covered = cliques.flat().sort((a, b) => a - b);
        expect(covered).toEqual(input.knows.map((_, i) => i));
        for (const clique of cliques) {
            for (const i of clique) {
                for (const j of clique) {
                    if (i !== j) expect(adjacency[i]!.includes(j)).toBe(true);
                }
            }
        }
        expect(Number(final.meta["cliqueCount"])).toBe(cliques.length);
    });

    it("uses the optimal number of transmissions on the default path", () => {
        const input = mod.defaultInput as Input;
        const final = drain(input).at(-1)!;
        expect(Number(final.meta["cliqueCount"])).toBe(minimumCliqueCover(adjacencyOf(input.knows)));
    });

    it("never beats the exact optimum and matches it on canonical graphs", () => {
        const families: Input[] = [
            { knows: [[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]] },
            { knows: [[], [], [], []] },
            { knows: [[1], [0], [3], [2]] },
            { knows: [[1, 2], [0], [0], []] },
        ];
        for (const family of families) {
            const final = drain(family).at(-1)!;
            const used = Number(final.meta["cliqueCount"]);
            expect(used).toBeGreaterThanOrEqual(minimumCliqueCover(adjacencyOf(family.knows)));
            expect(used).toBe(minimumCliqueCover(adjacencyOf(family.knows)));
        }
    });

    it("decodes every receiver and ignores one-way knowledge", () => {
        const final = drain(mod.defaultInput).at(-1)!;
        const decoded = final.meta["decoded"] as string[];
        expect(decoded.length).toBe((mod.defaultInput as Input).knows.length);
        expect(decoded.every((entry) => entry.endsWith(":ok"))).toBe(true);

        const oneWay = drain({ knows: [[1], []] }).at(-1)!;
        expect(oneWay.meta["cliques"]).toEqual([[0], [1]]);
        expect(oneWay.edges).toEqual([]);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const input = mod.defaultInput as Input;
        const frames = drain(input);
        checkFrames(frames, input.knows.length);
        const seen = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(JSON.stringify(drain(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
