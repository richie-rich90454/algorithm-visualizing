/**
 * chebyshev-spectral-differentiation.test.ts - Matrix properties, polynomial
 * exactness, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, {
    chebyshevDifferentialMatrix,
    chebyshevNodes,
} from "./chebyshev-spectral-differentiation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], N: number): void {
    expect(frames.length).toBeGreaterThanOrEqual(N + 3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(N + 1);
        expect(frame.meta["cols"]).toBe(5);
        expect(frame.entities.length).toBe((N + 1) * 5);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent derivative of the interpolant via Lagrange basis derivatives is
 * overkill here; instead check the matrix against analytic derivatives. */
function applyMatrix(D: number[][], f: number[]): number[] {
    return D.map((row) => row.reduce((sum, value, j) => sum + value * (f[j] ?? 0), 0));
}

describe("Chebyshev spectral differentiation", () => {
    it("builds a matrix whose rows sum to zero", () => {
        for (const N of [1, 2, 6, 12]) {
            const D = chebyshevDifferentialMatrix(N);
            expect(D.length).toBe(N + 1);
            D.forEach((row) => {
                expect(row.length).toBe(N + 1);
                const sum = row.reduce((a, b) => a + b, 0);
                expect(Math.abs(sum)).toBeLessThan(1e-9);
            });
        }
    });

    it("uses the Chebyshev-Lobatto nodes", () => {
        for (const N of [2, 5, 8]) {
            const nodes = chebyshevNodes(N);
            expect(nodes.length).toBe(N + 1);
            expect(nodes[0]).toBeCloseTo(1, 12);
            expect(nodes[N]).toBeCloseTo(-1, 12);
            nodes.forEach((x, j) => expect(x).toBeCloseTo(Math.cos((Math.PI * j) / N), 12));
        }
    });

    it("differentiates low-degree polynomials exactly", () => {
        for (const N of [4, 6, 10]) {
            const D = chebyshevDifferentialMatrix(N);
            const x = chebyshevNodes(N);
            for (const [f, df] of [
                [(v: number) => v, () => 1],
                [(v: number) => v * v, (v: number) => 2 * v],
                [(v: number) => v ** 3 - 2 * v, (v: number) => 3 * v * v - 2],
            ] as Array<[(v: number) => number, (v: number) => number]>) {
                const got = applyMatrix(D, x.map(f));
                got.forEach((value, i) => expect(value).toBeCloseTo(df(x[i] as number), 9));
            }
        }
    });

    it("matches the analytic derivative reported in the frames", () => {
        const frames = [...mod.run({ nodes: 8, fn: "exp" })];
        checkFrames(frames, 8);
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["maxError"])).toBeLessThan(1e-5);
        const derivatives = final["derivatives"] as number[];
        const exact = final["exact"] as number[];
        derivatives.forEach((value, i) => expect(value).toBeCloseTo(exact[i] as number, 5));
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
