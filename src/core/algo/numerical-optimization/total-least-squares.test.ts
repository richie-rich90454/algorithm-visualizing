/**
 * total-least-squares.test.ts - Principal-axis oracle, exact-line recovery,
 * residual identity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./total-least-squares";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], points: Array<[number, number]>): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(points.length + 3);
        expect(frame.entities.filter((e) => e.type === "node").length).toBe(points.length + 3);
        expect(frame.edges.length).toBe(1);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const centroid = frame.meta["centroid"] as number[];
        expect(centroid.length).toBe(2);
    });
}

/** Independent principal-axis oracle using the closed-form angle. */
function oracle(points: Array<[number, number]>) {
    const n = points.length;
    const meanX = points.reduce((sum, p) => sum + p[0], 0) / n;
    const meanY = points.reduce((sum, p) => sum + p[1], 0) / n;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (const [x, y] of points) {
        sxx += (x - meanX) ** 2;
        syy += (y - meanY) ** 2;
        sxy += (x - meanX) * (y - meanY);
    }
    const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    let dirX = Math.cos(angle);
    let dirY = Math.sin(angle);
    if (dirX < 0) {
        dirX = -dirX;
        dirY = -dirY;
    }
    const vertical = Math.abs(dirX) < 1e-9;
    const slope = vertical ? Number.POSITIVE_INFINITY : dirY / dirX;
    const intercept = vertical ? meanX : meanY - slope * meanX;
    const residual = Math.sqrt(
        points.reduce(
            (sum, [x, y]) =>
                sum +
                (y - (vertical ? meanY : slope * x + intercept)) ** 2 /
                    (1 + (vertical ? 0 : slope * slope)),
            0,
        ) / n,
    );
    const half = Math.hypot((sxx - syy) / 2, sxy);
    const lambdaLarge = (sxx + syy) / 2 + half;
    const lambdaSmall = (sxx + syy) / 2 - half;
    return {
        meanX,
        meanY,
        sxx,
        syy,
        sxy,
        slope,
        intercept,
        residual,
        lambdaLarge,
        lambdaSmall,
        vertical,
    };
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return frames[frames.length - 1]?.meta as Record<string, unknown>;
}

describe("TotalLeastSquares", () => {
    it("matches the principal-axis oracle on the default points", () => {
        const input = mod.defaultInput as { points: Array<[number, number]> };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points);
        const expected = oracle(input.points);
        const meta = finalMeta(frames);
        expect(meta["slope"] as number).toBeCloseTo(expected.slope, 9);
        expect(meta["intercept"] as number).toBeCloseTo(expected.intercept, 9);
        expect(meta["residual"] as number).toBeCloseTo(expected.residual, 9);
        const eigenvalues = meta["eigenvalues"] as number[];
        expect(eigenvalues[0]).toBeCloseTo(expected.lambdaLarge, 9);
        expect(eigenvalues[1]).toBeCloseTo(expected.lambdaSmall, 9);
        const scatter = meta["scatter"] as number[];
        [expected.sxx, expected.sxy, expected.sxy, expected.syy].forEach((value, index) => {
            expect(scatter[index] ?? Number.NaN).toBeCloseTo(value, 9);
        });
    });

    it("recovers an exact line", () => {
        const points: Array<[number, number]> = [
            [0, 1],
            [1, 3],
            [2, 5],
            [3, 7],
            [4, 9],
        ];
        const frames = [...mod.run({ points })];
        checkFrames(frames, points);
        const meta = finalMeta(frames);
        expect(meta["slope"] as number).toBeCloseTo(2, 9);
        expect(meta["intercept"] as number).toBeCloseTo(1, 9);
        expect(meta["residual"] as number).toBeCloseTo(0, 9);
    });

    it("keeps the line through the centroid", () => {
        const input = mod.defaultInput as { points: Array<[number, number]> };
        const frames = [...mod.run(input)];
        const meta = finalMeta(frames);
        const [meanX, meanY] = meta["centroid"] as number[];
        const slope = meta["slope"] as number;
        const intercept = meta["intercept"] as number;
        expect(slope * meanX! + intercept).toBeCloseTo(meanY!, 9);
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
