/**
 * granger-causality.test.ts - Independent QR regression oracle, decision checks, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./granger-causality";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    y: number[];
    lag: number;
}

/** Independent least squares via modified Gram-Schmidt QR. */
function qrOls(design: number[][], response: number[]): { beta: number[]; rss: number } {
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
    return { beta, rss: residuals.reduce((sum, value) => sum + value * value, 0) };
}

function oracleF(input: Input): { f: number; rssRestricted: number; rssUnrestricted: number } {
    const { x, y, lag } = input;
    const restricted: number[][] = [];
    const unrestricted: number[][] = [];
    const response: number[] = [];
    for (let t = lag; t < x.length; t += 1) {
        const own = [1];
        for (let i = 1; i <= lag; i += 1) {
            own.push(x[t - i] ?? 0);
        }
        const other: number[] = [];
        for (let i = 1; i <= lag; i += 1) {
            other.push(y[t - i] ?? 0);
        }
        restricted.push(own);
        unrestricted.push([...own, ...other]);
        response.push(x[t] ?? 0);
    }
    const rssRestricted = qrOls(restricted, response).rss;
    const rssUnrestricted = qrOls(unrestricted, response).rss;
    const dof = response.length - unrestricted[0]!.length;
    const f = ((rssRestricted - rssUnrestricted) / lag) / (rssUnrestricted / dof);
    return { f, rssRestricted, rssUnrestricted };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(8);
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

describe("Granger Causality F-Test", () => {
    it("matches an independent QR computation of the F statistic", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta;
        const expected = oracleF(input);
        expect(Number(meta["fStatistic"])).toBeCloseTo(expected.f, 8);
        expect(Number(meta["rssRestricted"])).toBeCloseTo(expected.rssRestricted, 8);
        expect(Number(meta["rssUnrestricted"])).toBeCloseTo(expected.rssUnrestricted, 8);
    });

    it("rejects when the past of Y drives X", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]!.meta;
        expect(meta["reject"]).toBe(true);
        expect(Number(meta["pValue"])).toBeLessThan(0.05);
    });

    it("does not reject for an unrelated X", () => {
        const y = (mod.defaultInput as { y: number[] }).y;
        const x = y.map((_value, t) => Math.sin(3 * t) + 0.2 * ((t % 5) - 2));
        const frames = [...mod.run({ x, y, lag: 2 })];
        const meta = frames[frames.length - 1]!.meta;
        expect(meta["reject"]).toBe(false);
        expect(Number(meta["pValue"])).toBeGreaterThan(0.05);
    });

    it("keeps the F statistic and p-value in range", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]!.meta;
        expect(Number(meta["fStatistic"])).toBeGreaterThanOrEqual(0);
        expect(Number(meta["pValue"])).toBeGreaterThanOrEqual(0);
        expect(Number(meta["pValue"])).toBeLessThanOrEqual(1);
        expect(Number(meta["criticalValue"])).toBeGreaterThan(0);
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
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
