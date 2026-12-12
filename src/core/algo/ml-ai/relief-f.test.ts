/**
 * relief-f.test.ts - Independent weight computation, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./relief-f";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    labels: number[];
    k: number;
}

/** Straightforward reference implementation of the ReliefF weight update. */
function reliefReference(points: number[][], labels: number[], k: number): number[] {
    const n = points.length;
    const d = Math.max(...points.map((point) => point.length));
    const ranges = Array.from({ length: d }, (_, f) => {
        const values = points.map((point) => point[f] ?? 0);
        const span = Math.max(...values) - Math.min(...values);
        return span > 0 ? span : 1;
    });
    const weights = new Array<number>(d).fill(0);
    for (let i = 0; i < n; i += 1) {
        const own = labels[i] ?? 0;
        const distance = (j: number): number => {
            let total = 0;
            for (let f = 0; f < d; f += 1) {
                total += (((points[i]?.[f] ?? 0) - (points[j]?.[f] ?? 0)) / (ranges[f] ?? 1)) ** 2;
            }
            return Math.sqrt(total);
        };
        const others = Array.from({ length: n }, (_, j) => j).filter((j) => j !== i).sort((a, b) => distance(a) - distance(b) || a - b);
        const hits = others.filter((j) => labels[j] === own).slice(0, k);
        const classes = [...new Set(labels)];
        const classCount = (label: number): number => labels.filter((value) => value === label).length;
        for (let f = 0; f < d; f += 1) {
            let delta = 0;
            for (const h of hits) delta -= Math.abs((points[i]?.[f] ?? 0) - (points[h]?.[f] ?? 0)) / (ranges[f] ?? 1) / Math.max(1, hits.length);
            for (const label of classes) {
                if (label === own) continue;
                const group = others.filter((j) => labels[j] === label).slice(0, k);
                if (group.length === 0) continue;
                const share = (classCount(label) / n) / Math.max(1e-9, 1 - classCount(own) / n);
                for (const m of group) delta += share * Math.abs((points[i]?.[f] ?? 0) - (points[m]?.[f] ?? 0)) / (ranges[f] ?? 1) / group.length;
            }
            weights[f] = (weights[f] ?? 0) + delta;
        }
    }
    const scale = Math.max(1e-9, ...weights.map((value) => Math.abs(value)));
    return weights.map((value) => value / scale);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("ReliefF", () => {
    it("matches an independent weight computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points.length);
        const final = frames[frames.length - 1]!.meta;
        const expected = reliefReference(input.points, input.labels, input.k);
        const actual = final["weights"] as number[];
        expect(actual.length).toBe(expected.length);
        for (let f = 0; f < expected.length; f += 1) {
            expect(actual[f]!).toBeCloseTo(expected[f]!, 10);
        }
        const ranking = final["ranking"] as number[];
        for (let i = 1; i < ranking.length; i += 1) {
            expect(actual[ranking[i - 1]!]!).toBeGreaterThanOrEqual(actual[ranking[i]!]!);
        }
    });

    it("covers every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const seen = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
