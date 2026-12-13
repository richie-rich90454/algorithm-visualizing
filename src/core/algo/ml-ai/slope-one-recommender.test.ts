/**
 * slope-one-recommender.test.ts - Independent Slope One oracle, deviation
 * check, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./slope-one-recommender";
import type { VisualFrame } from "@/types";

interface Input {
    ratings: Array<Array<number | null>>;
}

/** Independent reimplementation of Slope One predictions. */
function reference(input: Input): number[][] {
    const rows = input.ratings.length;
    const cols = Math.max(...input.ratings.map((row) => row.length));
    const value: number[][] = [];
    const known: boolean[][] = [];
    for (let r = 0; r < rows; r += 1) {
        value.push([]);
        known.push([]);
        for (let c = 0; c < cols; c += 1) {
            const raw = input.ratings[r]?.[c];
            const ok = raw !== null && raw !== undefined && Number.isFinite(Number(raw));
            (value[r] as number[]).push(ok ? Number(raw) : Number.NaN);
            (known[r] as boolean[]).push(ok);
        }
    }
    const count: number[][] = Array.from({ length: cols }, () => new Array<number>(cols).fill(0));
    const dev: number[][] = Array.from({ length: cols }, () => new Array<number>(cols).fill(0));
    for (let i = 0; i < cols; i += 1) {
        for (let j = i + 1; j < cols; j += 1) {
            let total = 0;
            let n = 0;
            for (let u = 0; u < rows; u += 1) {
                if (known[u]?.[i] && known[u]?.[j]) {
                    total += (value[u]?.[i] ?? 0) - (value[u]?.[j] ?? 0);
                    n += 1;
                }
            }
            if (n > 0) {
                (count[i] as number[])[j] = n;
                (count[j] as number[])[i] = n;
                (dev[i] as number[])[j] = total / n;
                (dev[j] as number[])[i] = -total / n;
            }
        }
    }
    const out = value.map((row) => row.slice());
    for (let u = 0; u < rows; u += 1) {
        for (let j = 0; j < cols; j += 1) {
            if (known[u]?.[j]) continue;
            let weighted = 0;
            let weight = 0;
            for (let i = 0; i < cols; i += 1) {
                const c = count[i]?.[j] ?? 0;
                if (i !== j && c > 0 && known[u]?.[i]) {
                    weighted += ((value[u]?.[i] ?? 0) - (dev[i]?.[j] ?? 0)) * c;
                    weight += c;
                }
            }
            if (weight > 0) {
                (out[u] as number[])[j] = weighted / weight;
            } else {
                const observed = value.map((row, r) => (known[r]?.[j] ? row[j] ?? 0 : Number.NaN)).filter((v) => Number.isFinite(v));
                (out[u] as number[])[j] = observed.length > 0 ? observed.reduce((a, b) => a + b, 0) / observed.length : 0;
            }
        }
    }
    return out;
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? 0);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("Slope One Recommender", () => {
    it("matches an independent predictor", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.ratings.length, Math.max(...input.ratings.map((r) => r.length)));
        const expected = reference(input);
        const actual = frames[frames.length - 1]?.meta["predictions"] as number[][];
        for (let r = 0; r < expected.length; r += 1) {
            for (let c = 0; c < (expected[r]?.length ?? 0); c += 1) {
                expect(actual[r]?.[c]).toBeCloseTo(expected[r]?.[c] ?? 0, 5);
            }
        }
    });

    it("reports deviations consistent with the co-rating counts", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (frame.codeLineNumber !== 2) continue;
            const total = Number(frame.meta["total"]);
            const count = Number(frame.meta["count"]);
            expect(Number(frame.meta["deviation"])).toBeCloseTo(total / count, 10);
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta["filled"]);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta["filled"]);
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
