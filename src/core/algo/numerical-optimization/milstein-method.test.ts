/**
 * milstein-method.test.ts - Independent recursion from recorded increments,
 * exact-solution reference, convergence, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./milstein-method";
import type { VisualFrame } from "@/types";

interface Params {
    mu: number;
    sigma: number;
    x0: number;
    steps: number;
    horizon: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[], steps: number): void {
    expect(frames.length).toBeGreaterThan(3);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThanOrEqual(1);
        expect(frame.entities.length).toBeLessThanOrEqual(steps + 1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
    });
    expect(seenLines.size).toBe(mod.pseudocode?.length);
}

/** Rebuild the Milstein and Euler recursions from the recorded increments. */
function rebuild(
    params: Params,
    increments: number[],
): { milstein: number[]; euler: number[]; exact: number[] } {
    const dt = params.horizon / params.steps;
    const milstein = [params.x0];
    const euler = [params.x0];
    const exact = [params.x0];
    let brownian = 0;
    for (let i = 0; i < increments.length; i += 1) {
        const dW = increments[i] ?? 0;
        const x = milstein[i] ?? 0;
        const e = euler[i] ?? 0;
        brownian += dW;
        milstein.push(
            x +
                params.mu * x * dt +
                params.sigma * x * dW +
                0.5 * params.sigma * params.sigma * x * (dW * dW - dt),
        );
        euler.push(e + params.mu * e * dt + params.sigma * e * dW);
        exact.push(
            params.x0 *
                Math.exp(
                    (params.mu - 0.5 * params.sigma * params.sigma) * (i + 1) * dt +
                        params.sigma * brownian,
                ),
        );
    }
    return { milstein, euler, exact };
}

describe("Milstein method", () => {
    it("matches an independent recursion and the exact solution", () => {
        const params: Params = { mu: 0.1, sigma: 0.4, x0: 1, steps: 16, horizon: 1, seed: 7 };
        const frames = [...mod.run(params)];
        checkFrames(frames, params.steps);
        const final = frames[frames.length - 1]?.meta;
        const increments = final?.["increments"] as number[];
        const rebuilt = rebuild(params, increments);
        const path = final?.["path"] as number[];
        const euler = final?.["euler"] as number[];
        const exact = final?.["exact"] as number[];
        path.forEach((value, index) =>
            expect(value).toBeCloseTo(rebuilt.milstein[index] ?? NaN, 10),
        );
        euler.forEach((value, index) => expect(value).toBeCloseTo(rebuilt.euler[index] ?? NaN, 10));
        exact.forEach((value, index) => expect(value).toBeCloseTo(rebuilt.exact[index] ?? NaN, 10));
        expect(Number(final?.["milsteinError"])).toBeCloseTo(
            Math.abs((rebuilt.milstein.at(-1) ?? 0) - (rebuilt.exact.at(-1) ?? 0)),
            10,
        );
    });

    it("converges and beats Euler-Maruyama on average", () => {
        const average = (steps: number): { milstein: number; euler: number } => {
            let milstein = 0;
            let euler = 0;
            for (let seed = 0; seed < 20; seed += 1) {
                const frames = [
                    ...mod.run({ mu: 0.1, sigma: 0.4, x0: 1, steps, horizon: 1, seed }),
                ];
                const final = frames[frames.length - 1]?.meta;
                milstein += Number(final?.["milsteinError"]);
                euler += Number(final?.["eulerError"]);
            }
            return { milstein: milstein / 20, euler: euler / 20 };
        };
        const coarse = average(16);
        const fine = average(64);
        expect(fine.milstein).toBeLessThan(coarse.milstein);
        expect(fine.euler).toBeLessThan(coarse.euler);
        expect(coarse.milstein).toBeLessThan(coarse.euler);
        expect(fine.milstein).toBeLessThan(fine.euler);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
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
