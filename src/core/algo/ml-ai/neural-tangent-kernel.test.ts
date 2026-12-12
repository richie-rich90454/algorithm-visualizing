/**
 * neural-tangent-kernel.test.ts - Central-difference Jacobian oracle,
 * symmetry, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./neural-tangent-kernel";
import type { VisualFrame } from "@/types";

interface Config {
    points: number[][];
    w1: number[][];
    b1: number[];
    w2: number[];
    b2: number;
}

interface Network {
    w1: number[][];
    b1: number[];
    w2: number[];
    b2: number;
}

function output(net: Network, x: number[]): number {
    const hidden = net.w1.map((row, index) => {
        const z = (net.b1[index] ?? 0) + row.reduce((acc, value, d) => acc + value * (x[d] ?? 0), 0);
        return Math.tanh(z);
    });
    return net.b2 + net.w2.reduce((acc, value, index) => acc + value * (hidden[index] ?? 0), 0);
}

function flatten(net: Network): number[] {
    return [...net.w1.flat(), ...net.b1, ...net.w2, net.b2];
}

function unflatten(params: number[], shape: { rows: number; cols: number }): Network {
    let cursor = 0;
    const w1: number[][] = [];
    for (let r = 0; r < shape.rows; r += 1) {
        const row: number[] = [];
        for (let c = 0; c < shape.cols; c += 1) {
            row.push(params[cursor++] ?? 0);
        }
        w1.push(row);
    }
    const b1 = params.slice(cursor, cursor + shape.rows);
    cursor += shape.rows;
    const w2 = params.slice(cursor, cursor + shape.rows);
    cursor += shape.rows;
    const b2 = params[cursor] ?? 0;
    return { w1, b1, w2, b2 };
}

/** Numerical kernel from central differences of the network output. */
function numericalKernel(config: Config): number[][] {
    const net: Network = { w1: config.w1, b1: config.b1, w2: config.w2, b2: config.b2 };
    const params = flatten(net);
    const shape = { rows: config.w1.length, cols: config.w1[0]?.length ?? 0 };
    const eps = 1e-5;
    const jacobian: number[][] = config.points.map(() => Array.from({ length: params.length }, () => 0));
    for (let p = 0; p < params.length; p += 1) {
        const plus = params.slice();
        const minus = params.slice();
        plus[p] = (plus[p] ?? 0) + eps;
        minus[p] = (minus[p] ?? 0) - eps;
        const netPlus = unflatten(plus, shape);
        const netMinus = unflatten(minus, shape);
        config.points.forEach((point, i) => {
            jacobian[i]![p] = (output(netPlus, point) - output(netMinus, point)) / (2 * eps);
        });
    }
    return config.points.map((_point, i) =>
        config.points.map((_other, j) =>
            jacobian[i]!.reduce((acc, value, p) => acc + value * (jacobian[j]?.[p] ?? 0), 0),
        ),
    );
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(n);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(n * n);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Neural Tangent Kernel", () => {
    it("matches a central-difference Jacobian oracle", () => {
        const config: Config = {
            points: [
                [1, 2],
                [-1, 0.5],
                [0.3, -0.7],
            ],
            w1: [
                [0.3, -0.2],
                [0.4, 0.1],
            ],
            b1: [0.05, -0.1],
            w2: [0.6, -0.4],
            b2: 0.2,
        };
        const frames = [...mod.run(config)];
        checkFrames(frames, config.points.length);
        const kernel = frames[frames.length - 1]?.meta["k"] as Array<Array<number | null>> | undefined;
        const expected = numericalKernel(config);
        for (let i = 0; i < expected.length; i += 1) {
            for (let j = 0; j < expected.length; j += 1) {
                expect(Number(kernel?.[i]?.[j])).toBeCloseTo(expected[i]?.[j] ?? 0, 5);
            }
        }
    });

    it("produces a symmetric matrix with positive diagonal", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const n = (mod.defaultInput as { points: number[][] }).points.length;
        checkFrames(frames, n);
        const kernel = frames[frames.length - 1]?.meta["k"] as Array<Array<number | null>>;
        for (let i = 0; i < n; i += 1) {
            expect(Number(kernel[i]?.[i])).toBeGreaterThan(0);
            for (let j = 0; j < n; j += 1) {
                expect(kernel[i]?.[j]).toBeCloseTo(Number(kernel[j]?.[i]), 12);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta["filled"]);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta["filled"]);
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
