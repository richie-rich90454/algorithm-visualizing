/**
 * stochastic-game-value-iteration.test.ts - Independent discretized maximin
 * oracle, fixed-point residual, pure-strategy bounds, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./stochastic-game-value-iteration";

type Cube = number[][][];
type Kernel = number[][][][];

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, index) => {
        expect(f.stepNumber).toBe(index);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? -1).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        seen.add(f.codeLineNumber ?? -1);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line), `line ${line} referenced`).toBe(true);
    }
}

/** Independent inner oracle: scan mixed row strategies on a fine grid. */
function matrixValueGrid(m: number[][], step = 0.0005): number {
    const a = m[0]?.[0] ?? 0;
    const b = m[0]?.[1] ?? 0;
    const c = m[1]?.[0] ?? 0;
    const d = m[1]?.[1] ?? 0;
    let best = Number.NEGATIVE_INFINITY;
    for (let p = 0; p <= 1 + 1e-9; p += step) {
        const v = Math.min(p * a + (1 - p) * c, p * b + (1 - p) * d);
        if (v > best) best = v;
    }
    return best;
}

function qMatrix(s: number, values: number[], rewards: Cube, transitions: Kernel, gamma: number): number[][] {
    return [0, 1].map((a) =>
        [0, 1].map((b) => {
            let expected = 0;
            for (let next = 0; next < values.length; next += 1) {
                expected += (transitions[s]?.[a]?.[b]?.[next] ?? 0) * (values[next] ?? 0);
            }
            return (rewards[s]?.[a]?.[b] ?? 0) + gamma * expected;
        }),
    );
}

function backup(values: number[], rewards: Cube, transitions: Kernel, gamma: number): number[] {
    return values.map((_, s) => matrixValueGrid(qMatrix(s, values, rewards, transitions, gamma)));
}

function reference(rewards: Cube, transitions: Kernel, gamma: number): number[] {
    let values = new Array<number>(rewards.length).fill(0);
    for (let iteration = 0; iteration < 600; iteration += 1) {
        const next = backup(values, rewards, transitions, gamma);
        const delta = Math.max(...next.map((v, i) => Math.abs(v - (values[i] ?? 0))));
        values = next;
        if (delta < 1e-6) break;
    }
    return values;
}

const rewards: Cube = [
    [
        [2, 0],
        [0, 1],
    ],
    [
        [1, 3],
        [4, 0],
    ],
];
const transitions: Kernel = [
    [
        [
            [0.7, 0.3],
            [0.5, 0.5],
        ],
        [
            [0.2, 0.8],
            [0.6, 0.4],
        ],
    ],
    [
        [
            [0.9, 0.1],
            [0.3, 0.7],
        ],
        [
            [0.4, 0.6],
            [0.5, 0.5],
        ],
    ],
];

describe("Stochastic Game Value Iteration", () => {
    it("matches a discretized-maximin reference on a two-state game", () => {
        const gamma = 0.85;
        const fs = frames({ gamma, tolerance: 1e-8, maxIterations: 120, rewards, transitions });
        shapes(fs);
        const last = fs[fs.length - 1]!;
        const values = last.meta.values as number[];
        const expected = reference(rewards, transitions, gamma);
        values.forEach((v, s) => {
            expect(v).toBeCloseTo(expected[s] ?? 0, 1);
        });
    });

    it("satisfies the Shapley fixed-point equation", () => {
        const gamma = 0.85;
        const fs = frames({ gamma, tolerance: 1e-8, maxIterations: 120, rewards, transitions });
        const values = fs[fs.length - 1]!.meta.values as number[];
        const residual = backup(values, rewards, transitions, gamma);
        residual.forEach((v, s) => {
            expect(Math.abs(v - (values[s] ?? 0))).toBeLessThan(0.02);
        });
    });

    it("stays between the pure-strategy lower and upper bounds", () => {
        const gamma = 0.85;
        const fs = frames({ gamma, tolerance: 1e-8, maxIterations: 120, rewards, transitions });
        const values = fs[fs.length - 1]!.meta.values as number[];
        values.forEach((v, s) => {
            const q = qMatrix(s, values, rewards, transitions, gamma);
            const lower = Math.max(Math.min(q[0]?.[0] ?? 0, q[0]?.[1] ?? 0), Math.min(q[1]?.[0] ?? 0, q[1]?.[1] ?? 0));
            const upper = Math.min(Math.max(q[0]?.[0] ?? 0, q[1]?.[0] ?? 0), Math.max(q[0]?.[1] ?? 0, q[1]?.[1] ?? 0));
            expect(v).toBeGreaterThanOrEqual(lower - 0.02);
            expect(v).toBeLessThanOrEqual(upper + 0.02);
        });
    });

    it("agrees with the closed form on a one-state game", () => {
        const singleRewards: Cube = [
            [
                [3, 0],
                [0, 1],
            ],
        ];
        const singleTransitions: Kernel = [
            [
                [[1], [1]],
                [[1], [1]],
            ],
        ];
        const gamma = 0.9;
        const fs = frames({ gamma, tolerance: 1e-10, maxIterations: 200, rewards: singleRewards, transitions: singleTransitions });
        const value = (fs[fs.length - 1]!.meta.values as number[])[0] ?? 0;
        const expected = matrixValueGrid(singleRewards[0] ?? []) / (1 - gamma);
        expect(value).toBeCloseTo(expected, 2);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
