import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hegselmann-krause-consensus";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent oracle: direct synchronous bounded-confidence averaging. */
function simulate(
    opinions: number[],
    confidence: number,
    maxSteps: number,
): { values: number[]; rounds: number } {
    let x = [...opinions];
    let rounds = 0;
    while (rounds < maxSteps) {
        rounds += 1;
        const next = x.map(
            (value) =>
                x
                    .filter((other) => Math.abs(other - value) <= confidence + 1e-12)
                    .reduce((sum, other) => sum + other, 0) /
                x.filter((other) => Math.abs(other - value) <= confidence + 1e-12).length,
        );
        const change = Math.max(...next.map((value, i) => Math.abs(value - x[i]!)));
        x = next;
        if (change < 1e-9) break;
    }
    return { values: x, rounds };
}

describe("Hegselmann-Krause Consensus", () => {
    it("matches an independent simulation on the default input", () => {
        const input = mod.defaultInput as {
            opinions: number[];
            confidence: number;
            maxSteps: number;
        };
        const expected = simulate(input.opinions, input.confidence, input.maxSteps);
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const last = frames.at(-1)!;
        const actual = last.meta["opinions"] as Record<string, number>;
        expected.values.forEach((value, i) => {
            expect(actual[String.fromCharCode(65 + i)]).toBeCloseTo(value, 6);
        });
        expect(last.meta["round"]).toBe(expected.rounds);
    });

    it("reports clusters that are internally close and externally separated", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames.at(-1)!;
        const values = Object.values(last.meta["opinions"] as Record<string, number>);
        const clusters = last.meta["clusters"] as number[][];
        expect(clusters.flat().sort()).toEqual(values.map((_, i) => i));
        const confidence = (mod.defaultInput as { confidence: number }).confidence;
        for (const cluster of clusters) {
            for (const a of cluster) {
                for (const b of cluster) {
                    expect(Math.abs(values[a]! - values[b]!)).toBeLessThanOrEqual(
                        confidence + 1e-9,
                    );
                }
            }
        }
        for (let i = 0; i < clusters.length; i += 1) {
            for (let j = i + 1; j < clusters.length; j += 1) {
                const gap = Math.min(
                    ...clusters[i]!.flatMap((a) =>
                        clusters[j]!.map((b) => Math.abs(values[a]! - values[b]!)),
                    ),
                );
                expect(gap).toBeGreaterThan(confidence - 1e-9);
            }
        }
    });

    it("handles full consensus and complete fragmentation", () => {
        const consensus = [...mod.run({ opinions: [0, 1, 2], confidence: 5, maxSteps: 20 })].at(
            -1,
        )!;
        expect(consensus.meta["clusterCount"]).toBe(1);
        const values = Object.values(consensus.meta["opinions"] as Record<string, number>);
        for (const value of values) {
            expect(value).toBeCloseTo(1, 9);
        }
        const fragmented = [...mod.run({ opinions: [0, 10], confidence: 1, maxSteps: 20 })].at(-1)!;
        expect(fragmented.meta["clusterCount"]).toBe(2);
    });

    it("references every pseudocode line", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(a.length);
        expect(generator.next().done).toBe(true);
    });
});
