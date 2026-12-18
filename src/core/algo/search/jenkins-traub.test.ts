/**
 * jenkins-traub.test.ts – Closed-form root oracle, residual checks, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./jenkins-traub";

const COEFFICIENTS = [1, -5, 8, -6];

/** Independent Horner evaluation of a real-coefficient polynomial at a complex point. */
function residual(coefficients: number[], z: [number, number]): number {
    let re = coefficients[0] ?? 0;
    let im = 0;
    for (let i = 1; i < coefficients.length; i += 1) {
        const nextRe = re * z[0] - im * z[1] + (coefficients[i] ?? 0);
        const nextIm = re * z[1] + im * z[0];
        re = nextRe;
        im = nextIm;
    }
    return Math.hypot(re, im);
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function sortedRoots(roots: number[][]): number[][] {
    return [...roots].sort((a, b) => {
        const byReal = (a[0] as number) - (b[0] as number);
        return Math.abs(byReal) > 1e-9 ? byReal : (a[1] as number) - (b[1] as number);
    });
}

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("point");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length).toBeGreaterThan(0);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("node");
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        });
    });
}

describe("JenkinsTraub", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(frames.length).toBeLessThan(500);
    });

    it("recovers the known roots of z^3 − 5z^2 + 8z − 6", () => {
        const final = collect(mod.defaultInput).at(-1)!;
        const roots = sortedRoots(final.meta.roots as number[][]);
        const expected = sortedRoots([
            [3, 0],
            [1, 1],
            [1, -1],
        ]);
        expect(roots).toHaveLength(3);
        roots.forEach((root, index) => {
            expect(root[0]).toBeCloseTo(expected[index]?.[0] as number, 4);
            expect(root[1]).toBeCloseTo(expected[index]?.[1] as number, 4);
        });
    });

    it("reports roots with near-zero polynomial residual", () => {
        const final = collect(mod.defaultInput).at(-1)!;
        for (const root of final.meta.roots as number[][]) {
            expect(residual(COEFFICIENTS, [root[0] as number, root[1] as number])).toBeLessThan(
                1e-5,
            );
        }
    });

    it("finds all roots of a quartic with four real roots", () => {
        const final = collect({ coefficients: [1, -10, 35, -50, 24], maxIterations: 24 }).at(-1)!;
        const roots = sortedRoots(final.meta.roots as number[][]);
        const expected = [1, 2, 3, 4];
        expect(roots).toHaveLength(4);
        roots.forEach((root, index) => {
            expect(root[0]).toBeCloseTo(expected[index] as number, 3);
            expect(Math.abs(root[1] as number)).toBeLessThan(1e-3);
        });
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.estimate)).toEqual(
            second.map((frame) => frame.meta.estimate),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([
            0, 1, 2, 3, 4, 5, 6, 7,
        ]);
    });
});
