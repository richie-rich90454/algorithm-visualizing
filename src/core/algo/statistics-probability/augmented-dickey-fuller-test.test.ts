/**
 * augmented-dickey-fuller-test.test.ts - Independent QR least-squares oracle, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./augmented-dickey-fuller-test";
import type { VisualFrame } from "@/types";

interface Input {
    series: number[];
    lag: number;
}

function buildDesign(series: number[], lag: number): { design: number[][]; response: number[] } {
    const differences = series.slice(1).map((value, index) => value - (series[index] ?? 0));
    const design: number[][] = [];
    const response: number[] = [];
    for (let t = lag + 1; t < series.length; t += 1) {
        const row = [1, series[t - 1] ?? 0];
        for (let i = 1; i <= lag; i += 1) {
            row.push(differences[t - 1 - i] ?? 0);
        }
        design.push(row);
        response.push(differences[t - 1] ?? 0);
    }
    return { design, response };
}

/** Independent least squares via modified Gram-Schmidt QR. */
function qrOls(design: number[][], response: number[]): { beta: number[]; rss: number; seGamma: number; t: number } {
    const n = design.length;
    const k = design[0]!.length;
    const q: number[][] = Array.from({ length: n }, () => new Array(k).fill(0));
    const r = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let j = 0; j < k; j += 1) {
        const v = design.map((row) => row[j] ?? 0);
        for (let i = 0; i < j; i += 1) {
            let dot = 0;
            for (let row = 0; row < n; row += 1) {
                dot += (q[row]![i] ?? 0) * (v[row] ?? 0);
            }
            r[i]![j] = dot;
            for (let row = 0; row < n; row += 1) {
                v[row] = (v[row] ?? 0) - dot * (q[row]![i] ?? 0);
            }
        }
        let norm = 0;
        for (const value of v) {
            norm += value * value;
        }
        norm = Math.sqrt(norm);
        r[j]![j] = norm;
        for (let row = 0; row < n; row += 1) {
            q[row]![j] = (v[row] ?? 0) / Math.max(1e-12, norm);
        }
    }
    const qty = new Array(k).fill(0);
    for (let j = 0; j < k; j += 1) {
        for (let row = 0; row < n; row += 1) {
            qty[j] += (q[row]![j] ?? 0) * (response[row] ?? 0);
        }
    }
    const beta = new Array(k).fill(0);
    for (let i = k - 1; i >= 0; i -= 1) {
        let sum = qty[i];
        for (let j = i + 1; j < k; j += 1) {
            sum -= (r[i]![j] ?? 0) * beta[j];
        }
        beta[i] = sum / Math.max(1e-12, r[i]![i] ?? 1);
    }
    const residuals = response.map((value, row) => value - design[row]!.reduce((sum, entry, j) => sum + entry * beta[j], 0));
    const rss = residuals.reduce((sum, value) => sum + value * value, 0);
    const sigma2 = rss / (n - k);
    const w = new Array(k).fill(0);
    for (let i = 0; i < k; i += 1) {
        let sum = i === 1 ? 1 : 0;
        for (let j = 0; j < i; j += 1) {
            sum -= (r[j]![i] ?? 0) * w[j];
        }
        w[i] = sum / Math.max(1e-12, r[i]![i] ?? 1);
    }
    const z = new Array(k).fill(0);
    for (let i = k - 1; i >= 0; i -= 1) {
        let sum = w[i];
        for (let j = i + 1; j < k; j += 1) {
            sum -= (r[i]![j] ?? 0) * z[j];
        }
        z[i] = sum / Math.max(1e-12, r[i]![i] ?? 1);
    }
    const seGamma = Math.sqrt(Math.max(0, sigma2 * z[1]));
    return { beta, rss, seGamma, t: beta[1] / seGamma };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Augmented Dickey-Fuller Test", () => {
    it("matches an independent QR least-squares fit", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const { design, response } = buildDesign(input.series, input.lag);
        const expected = qrOls(design, response);
        const meta = frames[frames.length - 1]!.meta;
        expect(Number(meta["gamma"])).toBeCloseTo(expected.beta[1], 8);
        expect(Number(meta["standardError"])).toBeCloseTo(expected.seGamma, 8);
        expect(Number(meta["tStatistic"])).toBeCloseTo(expected.t, 8);
        const rssFrame = frames.find((frame) => typeof frame.meta["rss"] === "number");
        expect(Number(rssFrame!.meta["rss"])).toBeCloseTo(expected.rss, 8);
    });

    it("rejects the unit root for a mean-reverting series", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]!.meta;
        expect(Number(meta["tStatistic"])).toBeLessThan(-2.86);
        expect(meta["reject"]).toBe(true);
    });

    it("uses the requested lag order", () => {
        const frames = [...mod.run({ series: (mod.defaultInput as { series: number[] }).series, lag: 3 })];
        const meta = frames[frames.length - 1]!.meta;
        expect(Number(meta["lag"])).toBe(3);
        expect(Number(meta["parameters"])).toBe(5);
    });

    it("is deterministic across runs", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
