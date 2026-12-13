/**
 * shapelet-transform.test.ts - Brute-force shapelet oracle, per-candidate
 * distance check, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./shapelet-transform";
import type { VisualFrame } from "@/types";

interface Input {
    series: number[][];
    labels: number[];
    length: number;
}

function minDistance(shapelet: number[], series: number[]): number {
    let best = Number.POSITIVE_INFINITY;
    for (let start = 0; start + shapelet.length <= series.length; start += 1) {
        let sum = 0;
        for (let t = 0; t < shapelet.length; t += 1) {
            const diff = (series[start + t] ?? 0) - (shapelet[t] ?? 0);
            sum += diff * diff;
        }
        best = Math.min(best, Math.sqrt(sum));
    }
    return Number.isFinite(best) ? best : 0;
}

function entropy(positive: number, negative: number): number {
    const total = positive + negative;
    if (total === 0) return 0;
    let h = 0;
    for (const count of [positive, negative]) {
        if (count > 0) {
            const p = count / total;
            h -= p * Math.log2(p);
        }
    }
    return h;
}

function bestSplit(distances: number[], positive: boolean[]): { threshold: number; gain: number } {
    const n = distances.length;
    const pos = positive.filter(Boolean).length;
    const parent = entropy(pos, n - pos);
    const values = [...new Set(distances)].sort((a, b) => a - b);
    let threshold = 0;
    let gain = Number.NEGATIVE_INFINITY;
    for (let i = 0; i + 1 < values.length; i += 1) {
        const t = ((values[i] ?? 0) + (values[i + 1] ?? 0)) / 2;
        let lp = 0;
        let ln = 0;
        let rp = 0;
        let rn = 0;
        for (let k = 0; k < n; k += 1) {
            if ((distances[k] ?? 0) < t) {
                if (positive[k]) lp += 1;
                else ln += 1;
            } else if (positive[k]) {
                rp += 1;
            } else {
                rn += 1;
            }
        }
        const g = parent - ((lp + ln) / n) * entropy(lp, ln) - ((rp + rn) / n) * entropy(rp, rn);
        if (g > gain + 1e-12) {
            gain = g;
            threshold = t;
        }
    }
    return { threshold, gain };
}

/** Independent exhaustive shapelet search. */
function reference(input: Input): { gain: number; source: number; start: number; threshold: number; shapelet: number[] } {
    const positive = input.labels.map((label) => label > 0);
    let bestGain = Number.NEGATIVE_INFINITY;
    let source = -1;
    let start = -1;
    let threshold = 0;
    for (let s = 0; s < input.series.length; s += 1) {
        const row = input.series[s] ?? [];
        for (let o = 0; o + input.length <= row.length; o += 1) {
            const shapelet = row.slice(o, o + input.length);
            const distances = input.series.map((other) => minDistance(shapelet, other));
            const split = bestSplit(distances, positive);
            if (split.gain > bestGain + 1e-12) {
                bestGain = split.gain;
                source = s;
                start = o;
                threshold = split.threshold;
            }
        }
    }
    return { gain: bestGain, source, start, threshold, shapelet: input.series[source]?.slice(start, start + input.length) ?? [] };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? 0);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("Shapelet Transform", () => {
    it("matches an exhaustive shapelet search", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.series.length);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["bestGain"])).toBeCloseTo(expected.gain, 10);
        expect(final?.["bestSource"]).toBe(expected.source);
        expect(final?.["bestStart"]).toBe(expected.start);
        expect(Number(final?.["bestThreshold"])).toBeCloseTo(expected.threshold, 10);
        expect(final?.["shapelet"]).toEqual(expected.shapelet);
    });

    it("recomputes every candidate distance profile independently", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            if (frame.codeLineNumber !== 1) continue;
            const source = Number(frame.meta["source"]);
            const start = Number(frame.meta["start"]);
            const shapelet = input.series[source]?.slice(start, start + input.length) ?? [];
            const expected = input.series.map((other) => minDistance(shapelet, other));
            const actual = frame.meta["distances"] as number[];
            expect(actual.length).toBe(expected.length);
            for (let i = 0; i < expected.length; i += 1) {
                expect(actual[i]).toBeCloseTo(expected[i] ?? 0, 9);
            }
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta["bestGain"]);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta["bestGain"]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
