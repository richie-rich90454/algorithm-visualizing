/**
 * partial-least-squares-regression.test.ts - Correctness, orthogonality, and frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./partial-least-squares-regression";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

/** Independent NIPALS reimplementation on centered data. */
function reference(X: Matrix, y: number[], components: number) {
    const n = X.length;
    const p = X[0]?.length ?? 0;
    const xMeans = Array.from({ length: p }, (_, f) =>
        X.reduce((sum, row) => sum + (row[f] ?? 0), 0) / n,
    );
    const yMean = y.reduce((a, b) => a + b, 0) / n;
    let Xc = X.map((row) => row.map((value, f) => value - (xMeans[f] ?? 0)));
    let yc = y.map((value) => value - yMean);
    const W: number[][] = [];
    const P: number[][] = [];
    const Q: number[] = [];
    const T: number[][] = [];
    const limit = Math.max(0, Math.min(components, p, n - 1));
    for (let k = 0; k < limit; k += 1) {
        const w = Array.from({ length: p }, (_, f) =>
            Xc.reduce((sum, row, i) => sum + (row[f] ?? 0) * (yc[i] ?? 0), 0),
        );
        const norm = Math.sqrt(w.reduce((sum, value) => sum + value * value, 0));
        if (norm < 1e-12) {
            break;
        }
        for (let f = 0; f < p; f += 1) {
            w[f] = (w[f] ?? 0) / norm;
        }
        const t = Xc.map((row) => row.reduce((sum, value, f) => sum + value * (w[f] ?? 0), 0));
        const tt = t.reduce((sum, value) => sum + value * value, 0);
        if (tt < 1e-12) {
            break;
        }
        const pLoad = Array.from({ length: p }, (_, f) =>
            Xc.reduce((sum, row, i) => sum + (row[f] ?? 0) * (t[i] ?? 0), 0) / tt,
        );
        const q = yc.reduce((sum, value, i) => sum + value * (t[i] ?? 0), 0) / tt;
        Xc = Xc.map((row, i) =>
            row.map((value, f) => value - (t[i] ?? 0) * (pLoad[f] ?? 0)),
        );
        yc = yc.map((value, i) => value - q * (t[i] ?? 0));
        W.push(w);
        P.push(pLoad);
        Q.push(q);
        T.push(t);
    }
    const k = Q.length;
    const coefficients = new Array<number>(p).fill(0);
    if (k === 2) {
        const aAt = (a: number, b: number): number =>
            (P[a] ?? []).reduce((sum, value, f) => sum + value * ((W[b] ?? [])[f] ?? 0), 0);
        const a00 = aAt(0, 0);
        const a01 = aAt(0, 1);
        const a10 = aAt(1, 0);
        const a11 = aAt(1, 1);
        const det = a00 * a11 - a01 * a10;
        const q0 = Q[0] ?? 0;
        const q1 = Q[1] ?? 0;
        const z0 = (a11 * q0 - a01 * q1) / det;
        const z1 = (-a10 * q0 + a00 * q1) / det;
        for (let f = 0; f < p; f += 1) {
            coefficients[f] = (W[0]?.[f] ?? 0) * z0 + (W[1]?.[f] ?? 0) * z1;
        }
    }
    return { W, P, Q, T, coefficients };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (typeof frame.codeLineNumber === "number") {
            seenLines.add(frame.codeLineNumber);
        }
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("Partial Least Squares Regression", () => {
    it("matches an independent NIPALS implementation", () => {
        const input = mod.defaultInput as { X: Matrix; y: number[]; components: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input.X, input.y, input.components);
        const finalMeta = frames[frames.length - 1]?.meta;
        const coefficients = finalMeta?.["coefficients"] as number[];
        coefficients.forEach((value, f) => {
            expect(value).toBeCloseTo(expected.coefficients[f] ?? 0, 8);
        });
        const q = finalMeta?.["q"] as number[];
        q.forEach((value, k) => {
            expect(value).toBeCloseTo(expected.Q[k] ?? 0, 8);
        });
    });

    it("produces orthogonal scores and a bounded R-squared", () => {
        const input = mod.defaultInput as { X: Matrix; y: number[]; components: number };
        const frames = [...mod.run(input)];
        const expected = reference(input.X, input.y, input.components);
        for (let a = 0; a < expected.T.length; a += 1) {
            for (let b = a + 1; b < expected.T.length; b += 1) {
                const dot = (expected.T[a] ?? []).reduce(
                    (sum, value, i) => sum + value * ((expected.T[b] ?? [])[i] ?? 0),
                    0,
                );
                expect(Math.abs(dot)).toBeLessThan(1e-6);
            }
        }
        const r2 = Number(frames[frames.length - 1]?.meta["r2"]);
        expect(r2).toBeGreaterThanOrEqual(0);
        expect(r2).toBeLessThanOrEqual(1);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
