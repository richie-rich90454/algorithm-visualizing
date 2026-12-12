/**
 * lin-concordance-correlation.test.ts - Independent moment oracle, agreement bound, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./lin-concordance-correlation";
import type { VisualFrame } from "@/types";

interface Input {
    xs: number[];
    ys: number[];
}

function moments(xs: number[], ys: number[]): { meanX: number; meanY: number; varX: number; varY: number; cov: number } {
    const n = xs.length;
    const meanX = xs.reduce((a, b) => a + b, 0) / n;
    const meanY = ys.reduce((a, b) => a + b, 0) / n;
    const varX = xs.reduce((acc, x) => acc + (x - meanX) * (x - meanX), 0) / n;
    const varY = ys.reduce((acc, y) => acc + (y - meanY) * (y - meanY), 0) / n;
    const cov = xs.reduce((acc, x, i) => acc + (x - meanX) * ((ys[i] ?? 0) - meanY), 0) / n;
    return { meanX, meanY, varX, varY, cov };
}

function reference(xs: number[], ys: number[]): number {
    const { meanX, meanY, varX, varY, cov } = moments(xs, ys);
    return (2 * cov) / (varX + varY + (meanX - meanY) * (meanX - meanY));
}

function pearson(xs: number[], ys: number[]): number {
    const { varX, varY, cov } = moments(xs, ys);
    return cov / Math.sqrt(varX * varY);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Lin Concordance Correlation", () => {
    it("matches an independent two-pass moment computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta;
        const { meanX, meanY, varX, varY, cov } = moments(input.xs, input.ys);
        expect(Number(meta["meanX"])).toBeCloseTo(meanX, 10);
        expect(Number(meta["meanY"])).toBeCloseTo(meanY, 10);
        expect(Number(meta["varX"])).toBeCloseTo(varX, 10);
        expect(Number(meta["varY"])).toBeCloseTo(varY, 10);
        expect(Number(meta["cov"])).toBeCloseTo(cov, 10);
        expect(Number(meta["ccc"])).toBeCloseTo(reference(input.xs, input.ys), 10);
    });

    it("never exceeds Pearson correlation in magnitude", () => {
        for (const input of [
            { xs: [1, 2, 3, 4, 5], ys: [2, 4, 6, 8, 10] },
            { xs: [1, 2, 3, 4, 5], ys: [1, 2, 3, 4, 5] },
            { xs: [-3, 0, 2, 7], ys: [4, 1, 0, -2] },
        ]) {
            const frames = [...mod.run(input)];
            const ccc = Number(frames[frames.length - 1]!.meta["ccc"]);
            expect(Math.abs(ccc)).toBeLessThanOrEqual(Math.abs(pearson(input.xs, input.ys)) + 1e-12);
        }
    });

    it("equals one for perfect agreement", () => {
        const values = [1, 2, 3, 4];
        const frames = [...mod.run({ xs: values, ys: values })];
        expect(Number(frames[frames.length - 1]!.meta["ccc"])).toBeCloseTo(1, 12);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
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
