/**
 * ramsey-reset.test.ts - Independent QR residual oracle, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ramsey-reset-test";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    y: number[];
    powers: number;
}

/** Residual sum of squares from modified Gram-Schmidt, a different solver. */
function rssByQR(design: number[][], y: number[]): number {
    const columns = design[0]?.length ?? 0;
    const basis: number[][] = [];
    for (let c = 0; c < columns; c += 1) {
        let vector = design.map((row) => row[c]!);
        for (const q of basis) {
            const projection = q.reduce((sum, value, i) => sum + value * vector[i]!, 0);
            vector = vector.map((value, i) => value - projection * q[i]!);
        }
        const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
        if (norm > 1e-12) basis.push(vector.map((value) => value / norm));
    }
    let explained = 0;
    for (const q of basis) {
        const projection = q.reduce((sum, value, i) => sum + value * y[i]!, 0);
        explained += projection * projection;
    }
    return y.reduce((sum, value) => sum + value * value, 0) - explained;
}

/** Restricted fit by the explicit two-parameter normal equations. */
function restrictedFit(x: number[], y: number[]): { intercept: number; slope: number; fitted: number[] } {
    const n = x.length;
    const sx = x.reduce((s, v) => s + v, 0);
    const sy = y.reduce((s, v) => s + v, 0);
    const sxx = x.reduce((s, v) => s + v * v, 0);
    const sxy = x.reduce((s, v, i) => s + v * y[i]!, 0);
    const det = n * sxx - sx * sx;
    const intercept = (sy * sxx - sx * sxy) / det;
    const slope = (n * sxy - sx * sy) / det;
    return { intercept, slope, fitted: x.map((value) => intercept + slope * value) };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Ramsey RESET Test", () => {
    it("matches an independent QR computation of the F statistic", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.x.length);
        const restricted = restrictedFit(input.x, input.y);
        const restrictedRss = rssByQR(input.x.map((value) => [1, value]), input.y);
        const auxiliaryDesign = input.x.map((value, index) => [
            1,
            value,
            ...Array.from({ length: input.powers }, (_, p) => Math.pow(restricted.fitted[index]!, p + 2)),
        ]);
        const auxiliaryRss = rssByQR(auxiliaryDesign, input.y);
        const df = input.x.length - 2 - input.powers;
        const expected = ((restrictedRss - auxiliaryRss) / input.powers) / (auxiliaryRss / df);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["f"])).toBeCloseTo(expected, 8);
        expect(Number(meta?.["rssRestricted"])).toBeCloseTo(restrictedRss, 8);
        expect(Number(meta?.["rssAuxiliary"])).toBeCloseTo(auxiliaryRss, 8);
        expect(Number(meta?.["pValue"])).toBeGreaterThanOrEqual(0);
        expect(Number(meta?.["pValue"])).toBeLessThanOrEqual(1);
    });

    it("gives a small p-value for a strongly curved response", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(Number(frames[frames.length - 1]?.meta["pValue"])).toBeLessThan(0.05);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a[a.length - 1]?.meta).toEqual(b[b.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
