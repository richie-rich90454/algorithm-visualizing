/**
 * parareal.test.ts - Independent RK4 reference, exactness after N sweeps,
 * error decrease, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./parareal";
import type { VisualFrame } from "@/types";

interface PararealInput {
    intervals?: number;
    iterations?: number;
    fineSteps?: number;
    horizon?: number;
    u0?: number;
    fn?: string;
}

const FNS: Record<string, (t: number, u: number) => number> = {
    decay: (_t, u) => -u,
    logistic: (_t, u) => u * (1 - u),
    cubic: (t) => t * t,
};

/** Independent RK4 reference with many small steps. */
function reference(input: Required<PararealInput>, steps = 4000): number {
    const f = FNS[input.fn] ?? FNS.decay!;
    const h = input.horizon / steps;
    let u = input.u0;
    for (let i = 0; i < steps; i += 1) {
        const t = i * h;
        const k1 = f(t, u);
        const k2 = f(t + h / 2, u + (h / 2) * k1);
        const k3 = f(t + h / 2, u + (h / 2) * k2);
        const k4 = f(t + h, u + h * k3);
        u += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    }
    return u;
}

function normalize(input: PararealInput): Required<PararealInput> {
    const intervals =
        typeof input.intervals === "number"
            ? Math.max(2, Math.min(16, Math.floor(input.intervals)))
            : 8;
    const fineSteps =
        typeof input.fineSteps === "number"
            ? Math.max(1, Math.min(16, Math.floor(input.fineSteps)))
            : 4;
    return {
        intervals,
        iterations:
            typeof input.iterations === "number"
                ? Math.max(1, Math.min(intervals, Math.floor(input.iterations)))
                : 4,
        fineSteps,
        horizon: typeof input.horizon === "number" && input.horizon > 0 ? input.horizon : 4,
        u0: typeof input.u0 === "number" ? input.u0 : 1,
        fn: input.fn === "logistic" || input.fn === "cubic" ? input.fn : "decay",
    };
}

function checkFrames(frames: VisualFrame[], intervals: number): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities).toHaveLength(5 * (intervals + 1));
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect((frame.meta["current"] as number[])[0]).toBe(frame.meta["u0"]);
    });
}

function runCase(input: PararealInput): Record<string, unknown> {
    const frames = [...mod.run(input)];
    const params = normalize(input);
    checkFrames(frames, params.intervals);
    return frames[frames.length - 1]!.meta as Record<string, unknown>;
}

describe("Parareal", () => {
    it("matches a fine RK4 reference after one sweep per slice", () => {
        const input: PararealInput = {
            intervals: 8,
            iterations: 8,
            fineSteps: 4,
            horizon: 4,
            u0: 1,
            fn: "decay",
        };
        const meta = runCase(input);
        const expected = reference(normalize(input));
        const trajectory = meta["current"] as number[];
        expect(trajectory).toHaveLength(9);
        expect(trajectory[8]!).toBeCloseTo(expected, 6);
        expect(trajectory[8]!).toBeCloseTo(Math.exp(-4), 5);
    });

    it("solves an exactly integrable right-hand side", () => {
        const input: PararealInput = {
            intervals: 6,
            iterations: 6,
            fineSteps: 6,
            horizon: 3,
            u0: 2,
            fn: "cubic",
        };
        const meta = runCase(input);
        const expected = reference(normalize(input));
        const exact = 2 + 27 / 3;
        expect((meta["current"] as number[])[6]!).toBeCloseTo(expected, 6);
        expect((meta["current"] as number[])[6]!).toBeCloseTo(exact, 5);
    });

    it("shrinks the update as iterations proceed", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const errors = frames
            .filter((frame) => frame.codeLineNumber === 8)
            .map((frame) => Number(frame.meta["error"]));
        expect(errors.length).toBeGreaterThan(1);
        expect(errors[errors.length - 1]!).toBeLessThan(errors[0]!);
    });

    it("references every pseudocode line in the default run", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
            mod.pseudocode?.length ?? 0,
        );
    });

    it("is deterministic across runs", () => {
        const first = runCase(mod.defaultInput as PararealInput);
        const second = runCase(mod.defaultInput as PararealInput);
        expect(first["current"]).toEqual(second["current"]);
        expect(first["error"]).toBe(second["error"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
    });
});
