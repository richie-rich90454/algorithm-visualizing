/**
 * liquid-time-constant-network.test.ts - Independent Euler reference, bounds,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./liquid-time-constant-network";
import type { VisualFrame } from "@/types";

interface Config {
    steps: number;
    dt: number;
    x0: number[];
    input: number[];
    w: number[][];
    u: number[];
    b: number[];
    v: number[][];
    q: number[];
    a: number[];
}

function dot(row: number[], vector: number[]): number {
    return row.reduce((acc, value, index) => acc + value * (vector[index] ?? 0), 0);
}

/** Independent explicit Euler integration of the same continuous system. */
function reference(config: Config): number[] {
    let x = config.x0.slice();
    for (let t = 0; t < config.steps; t += 1) {
        const driveInput = config.input[t] ?? 0;
        const tau = [0, 1].map((i) =>
            1 / (1 + Math.exp(-((config.a[i] ?? 0) + dot(config.v[i] ?? [], x) + (config.q[i] ?? 0) * driveInput))),
        );
        const drive = [0, 1].map((i) =>
            Math.tanh(dot(config.w[i] ?? [], x) + (config.u[i] ?? 0) * driveInput + (config.b[i] ?? 0)),
        );
        x = [0, 1].map((i) => (x[i] ?? 0) + config.dt * (-(x[i] ?? 0) / (tau[i] ?? 1) + (drive[i] ?? 0)));
    }
    return x;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(frame.entities.length - 1);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number(frame.meta["tau0"])).toBeGreaterThan(0);
        expect(Number(frame.meta["tau0"])).toBeLessThan(1);
        expect(Number(frame.meta["tau1"])).toBeGreaterThan(0);
        expect(Number(frame.meta["tau1"])).toBeLessThan(1);
    });
}

describe("Liquid Time-Constant Network", () => {
    it("matches an independent Euler integration", () => {
        const config: Config = {
            steps: 15,
            dt: 0.05,
            x0: [0.3, -0.2],
            input: [0.5, -0.4, 0.8, 0.1, -0.6, 0.2, 0.7, -0.3, 0.4, 0, 0.9, -0.5, 0.2, 0.3, -0.1],
            w: [
                [0.4, -0.2],
                [0.1, 0.5],
            ],
            u: [0.6, -0.3],
            b: [0.05, -0.05],
            v: [
                [0.1, 0.2],
                [-0.2, 0.1],
            ],
            q: [0.3, -0.1],
            a: [0.1, -0.1],
        };
        const frames = [...mod.run(config)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const expected = reference(config);
        expect(Number(final?.["x0"])).toBeCloseTo(expected[0] ?? 0, 12);
        expect(Number(final?.["x1"])).toBeCloseTo(expected[1] ?? 0, 12);
    });

    it("keeps the state bounded on the default trajectory", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (const frame of frames) {
            expect(Math.abs(Number(frame.meta["x0"]))).toBeLessThan(5);
            expect(Math.abs(Number(frame.meta["x1"]))).toBeLessThan(5);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => [f.meta["x0"], f.meta["x1"]]);
        const second = [...mod.run(mod.defaultInput)].map((f) => [f.meta["x0"], f.meta["x1"]]);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
