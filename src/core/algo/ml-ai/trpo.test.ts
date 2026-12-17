/**
 * trpo.test.ts - Independent path-enumeration return oracle, finite-difference
 * gradient check, trust-region invariant, frame shape, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./trpo";
import type { VisualFrame } from "@/types";

interface Input {
    horizon: number;
    gamma: number;
    delta: number;
    iterations: number;
    damping: number;
}

function probs(theta: number[], s: number): number[] {
    if (s >= 2) return [1, 0];
    const t0 = theta[2 * s] ?? 0;
    const t1 = theta[2 * s + 1] ?? 0;
    const e0 = Math.exp(t0);
    const e1 = Math.exp(t1);
    return [e0 / (e0 + e1), e1 / (e0 + e1)];
}

/** Independent oracle: enumerate every action path and weight it by its probability. */
function pathReturn(theta: number[], horizon: number, gamma: number): number {
    const rec = (t: number, s: number, discount: number): number => {
        if (t === horizon) return 0;
        const p = probs(theta, s);
        let acc = 0;
        for (let a = 0; a < 2; a += 1) {
            const ns = a === 0 ? s : Math.min(s + 1, 2);
            const rew = a === 1 && s === 1 ? 1 : 0;
            acc += (p[a] ?? 0) * (rew * discount + rec(t + 1, ns, discount * gamma));
        }
        return acc;
    };
    return rec(0, 0, 1);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(4);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(typeof frame.meta["returnValue"]).toBe("number");
    });
}

describe("Trust Region Policy Optimization", () => {
    it("matches the independent path-enumeration return oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const theta = final?.meta["theta"] as number[];
        expect(Number(final?.meta["returnValue"])).toBeCloseTo(
            pathReturn(theta, input.horizon, input.gamma),
            9,
        );
    });

    it("computes the exact policy gradient (finite-difference check)", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const withGrad = frames.find((frame) => Array.isArray(frame.meta["grad"]));
        expect(withGrad).toBeDefined();
        const theta = withGrad?.meta["theta"] as number[];
        const grad = withGrad?.meta["grad"] as number[];
        const eps = 1e-5;
        for (let i = 0; i < 4; i += 1) {
            const plus = theta.slice();
            const minus = theta.slice();
            plus[i] = (plus[i] ?? 0) + eps;
            minus[i] = (minus[i] ?? 0) - eps;
            const numeric =
                (pathReturn(plus, input.horizon, input.gamma) -
                    pathReturn(minus, input.horizon, input.gamma)) /
                (2 * eps);
            expect(Math.abs(numeric - (grad[i] ?? 0))).toBeLessThan(1e-4);
        }
    });

    it("keeps every accepted update inside the trust region", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const accepted = frames.filter((frame) => frame.meta["accepted"] === true);
        expect(accepted.length).toBeGreaterThan(0);
        for (const frame of accepted) {
            expect(Number(frame.meta["kl"])).toBeLessThanOrEqual(input.delta + 1e-9);
        }
    });

    it("does not reduce the expected return", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const returns = frames
            .filter((frame) => frame.meta["improvement"] !== undefined)
            .map((frame) => Number(frame.meta["returnValue"]));
        for (let i = 1; i < returns.length; i += 1) {
            expect(returns[i] ?? -Infinity).toBeGreaterThanOrEqual((returns[i - 1] ?? 0) - 1e-9);
        }
        expect(returns.at(-1) ?? -Infinity).toBeGreaterThanOrEqual(
            Number(frames[1]?.meta["returnValue"]) - 1e-9,
        );
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
