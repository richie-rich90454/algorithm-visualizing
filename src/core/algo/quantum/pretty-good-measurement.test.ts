/**
 * pretty-good-measurement.test.ts - Jacobi-angle oracle, Helstrom check,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./pretty-good-measurement";
import type { VisualFrame } from "@/types";

type Mat2 = [[number, number], [number, number]];

/** Independent inverse square root via the eigenvector angle. */
function inverseSquareRoot(m: Mat2): Mat2 {
    const [[a, b], [, d]] = m;
    const theta = 0.5 * Math.atan2(2 * b, a - d);
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const high = a * c * c + 2 * b * c * s + d * s * s;
    const low = a * s * s - 2 * b * c * s + d * c * c;
    const h = 1 / Math.sqrt(high);
    const l = 1 / Math.sqrt(low);
    return [
        [c * c * h + s * s * l, c * s * h - c * s * l],
        [c * s * h - c * s * l, s * s * h + c * c * l],
    ];
}

/** Independent success probability from angles in degrees and priors. */
function reference(angles: number[], priors: number[]): number {
    const vectors = angles.map((degrees) => {
        const radians = (degrees * Math.PI) / 180;
        return [Math.cos(radians), Math.sin(radians)] as [number, number];
    });
    const mixture: Mat2 = [
        [0, 0],
        [0, 0],
    ];
    vectors.forEach((v, i) => {
        mixture[0][0] += priors[i]! * v[0] * v[0];
        mixture[0][1] += priors[i]! * v[0] * v[1];
        mixture[1][0] += priors[i]! * v[1] * v[0];
        mixture[1][1] += priors[i]! * v[1] * v[1];
    });
    const root = inverseSquareRoot(mixture);
    let total = 0;
    vectors.forEach((v, i) => {
        const rv = [root[0][0] * v[0] + root[0][1] * v[1], root[1][0] * v[0] + root[1][1] * v[1]];
        const overlap = v[0] * rv[0] + v[1] * rv[1];
        total += priors[i]! * priors[i]! * overlap * overlap;
    });
    return total;
}

function checkFrames(frames: VisualFrame[], count: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(count);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Pretty-Good Measurement", () => {
    it("matches an independent eigen-angle computation", () => {
        const cases: Array<{ angles: number[]; priors: number[] }> = [
            { angles: [0, 60, 120], priors: [1 / 3, 1 / 3, 1 / 3] },
            { angles: [0, 30], priors: [0.5, 0.5] },
            { angles: [0, 45, 90, 135], priors: [0.1, 0.2, 0.3, 0.4] },
            { angles: [10, 100, 200], priors: [0.6, 0.3, 0.1] },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.angles.length);
            const final = frames[frames.length - 1]?.meta;
            expect(Number(final?.["total"])).toBeCloseTo(
                reference(testCase.angles, testCase.priors),
                10,
            );
        }
    });

    it("equals the Helstrom bound for two equiprobable states", () => {
        const angles = [0, 90];
        const frames = [...mod.run({ angles, priors: [0.5, 0.5] })];
        const total = Number(frames[frames.length - 1]?.meta["total"]);
        const overlap = Math.cos(Math.PI / 2);
        const helstrom = (1 + Math.sqrt(1 - 4 * 0.25 * overlap * overlap)) / 2;
        expect(total).toBeCloseTo(helstrom, 12);
        expect(total).toBeGreaterThan(0.5);
    });

    it("beats the best single guess and keeps a normalized mixture", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["total"])).toBeGreaterThan(Number(final?.["baseline"]));
        const mixture = final?.["mixture"] as number[];
        expect(mixture[0]! + mixture[3]!).toBeCloseTo(1, 12);
        expect(Number(final?.["total"])).toBeLessThanOrEqual(1);
    });

    it("handles a single state and identical states without exceeding one", () => {
        const single = [...mod.run({ angles: [30], priors: [1] })].at(-1)!.meta;
        expect(Number(single["total"])).toBeCloseTo(1, 10);
        const identical = [...mod.run({ angles: [30, 30], priors: [0.5, 0.5] })].at(-1)!.meta;
        expect(Number(identical["total"])).toBeCloseTo(0.5, 10);
        expect(Number(identical["total"])).toBeLessThanOrEqual(1);
    });

    it("emits deterministic frames and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
