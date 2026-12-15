/**
 * friendship-paradox.test.ts - Independent degree bookkeeping, the exact
 * size-bias identity, sampled concentration, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./friendship-paradox";
import type { VisualFrame } from "@/types";

interface Input {
    nodeCount: number;
    edges: [number, number][];
    seed: number;
    samples: number;
}

function checkFrames(frames: VisualFrame[]): void {
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Friendship paradox", () => {
    it("matches independent degree statistics and the size-bias identity", () => {
        const input = { ...(mod.defaultInput as Input), samples: 120 };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;

        const degree = new Array<number>(input.nodeCount).fill(0);
        for (const [u, v] of input.edges) {
            degree[u] = (degree[u] ?? 0) + 1;
            degree[v] = (degree[v] ?? 0) + 1;
        }
        const total = degree.reduce((s, d) => s + d, 0);
        const mean = total / input.nodeCount;
        const weighted = degree.reduce((s, d) => s + d * d, 0) / total;

        expect(final["meanDegree"]).toBeCloseTo(mean, 12);
        expect(final["weightedMean"]).toBeCloseTo(weighted, 12);
        expect(weighted).toBeGreaterThanOrEqual(mean);

        const neighborSums = final["neighborSums"] as number[];
        const averageNeighbor = final["averageNeighbor"] as number[];
        expect(neighborSums.reduce((s, v) => s + v, 0)).toBeCloseTo(
            degree.reduce((s, d) => s + d * d, 0),
            12,
        );
        averageNeighbor.forEach((avg, v) => {
            expect(avg).toBeCloseTo(neighborSums[v]! / degree[v]!, 12);
        });
        expect(averageNeighbor.some((avg, v) => avg > degree[v]!)).toBe(true);
    });

    it("concentrates the sampled mean near the degree-weighted mean", () => {
        const input = { ...(mod.defaultInput as Input), samples: 120 };
        const final = [...mod.run(input)].at(-1)!.meta;
        const sampledMean = Number(final["sampledMean"]);
        expect(Math.abs(sampledMean - Number(final["weightedMean"]))).toBeLessThan(0.5);
        expect((final["sampled"] as number[]).length).toBe(input.samples);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
