/**
 * active-learning-uncertainty.test.ts - Entropy oracle, query rule, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./active-learning-uncertainty";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Input {
    points: Point[];
    labels: number[];
    initial: number[];
    rounds: number;
}

function oracleEntropies(points: Point[], labels: number[], labeled: number[]): number[] {
    const k = Math.min(3, labeled.length);
    return points.map((point) => {
        const ranked = labeled
            .map((other) => ({
                other,
                distance: (point[0] - points[other]![0]) ** 2 + (point[1] - points[other]![1]) ** 2,
            }))
            .sort((a, b) =>
                a.distance !== b.distance ? a.distance - b.distance : a.other - b.other,
            )
            .slice(0, k);
        const zeros = ranked.filter((entry) => labels[entry.other] === 0).length;
        const ones = ranked.length - zeros;
        const p0 = (zeros + 1) / (k + 2);
        const p1 = (ones + 1) / (k + 2);
        return -(p0 * Math.log2(p0) + p1 * Math.log2(p1));
    });
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["entropies"]).toBeInstanceOf(Array);
    });
    const used = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Active Learning (Uncertainty Sampling)", () => {
    it("matches an independent entropy oracle and always queries the maximum", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const queryFrames = frames.filter(
            (frame) => frame.meta["phase"] === "select" && Number(frame.meta["selected"]) >= 0,
        );
        expect(queryFrames.length).toBe(input.rounds);

        let labeled = [...input.initial].sort((a, b) => a - b);
        for (const frame of queryFrames) {
            expect(frame.meta["labeled"]).toEqual(labeled);
            const expected = oracleEntropies(input.points, input.labels, labeled);
            const emitted = frame.meta["entropies"] as number[];
            expected.forEach((value, index) => {
                expect(emitted[index]).toBeCloseTo(value, 10);
            });
            let best = -1;
            let bestEntropy = -1;
            for (let index = 0; index < input.points.length; index += 1) {
                if (labeled.includes(index)) continue;
                if (expected[index]! > bestEntropy + 1e-12) {
                    bestEntropy = expected[index]!;
                    best = index;
                }
            }
            expect(frame.meta["selected"]).toBe(best);
            labeled = [...labeled, best].sort((a, b) => a - b);
        }

        const final = frames[frames.length - 1]!;
        expect(final.meta["labeled"]).toEqual(labeled);
        expect(new Set(labeled).size).toBe(labeled.length);
    });

    it("keeps entropies in range and probabilities normalized", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (const frame of frames) {
            const p0 = frame.meta["p0"] as number[];
            const p1 = frame.meta["p1"] as number[];
            const entropies = frame.meta["entropies"] as number[];
            for (let i = 0; i < p0.length; i += 1) {
                expect(p0[i]! + p1[i]!).toBeCloseTo(1, 12);
                expect(entropies[i]!).toBeGreaterThanOrEqual(0);
                expect(entropies[i]!).toBeLessThanOrEqual(1 + 1e-12);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const b = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(a).toEqual(b);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
