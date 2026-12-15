/**
 * hsic.test.ts - Independent matrix oracle, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hsic";
import type { VisualFrame } from "@/types";

interface Input {
    xs: number[];
    ys: number[];
    sigma: number;
    permutations: number;
    seed: number;
}

/** Independent HSIC oracle that multiplies by the explicit centering matrix H. */
function reference(xs: number[], ys: number[], sigma: number): number {
    const n = xs.length;
    const kernel = (a: number[], b: number[]): number[][] => {
        const result: number[][] = [];
        for (let i = 0; i < n; i += 1) {
            const row: number[] = [];
            for (let j = 0; j < n; j += 1) {
                const diff = (a[i] ?? 0) - (b[j] ?? 0);
                row.push(Math.exp(-(diff * diff) / (2 * sigma * sigma)));
            }
            result.push(row);
        }
        return result;
    };
    const k = kernel(xs, xs);
    const l = kernel(ys, ys);
    const h = (i: number, j: number): number => (i === j ? 1 - 1 / n : -1 / n);
    let total = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            let centeredK = 0;
            let centeredL = 0;
            for (let a = 0; a < n; a += 1) {
                for (let b = 0; b < n; b += 1) {
                    centeredK += h(i, a) * (k[a]?.[b] ?? 0) * h(b, j);
                    centeredL += h(i, a) * (l[a]?.[b] ?? 0) * h(b, j);
                }
            }
            total += centeredK * centeredL;
        }
    }
    return total / ((n - 1) * (n - 1));
}

function checkFrames(frames: VisualFrame[], permutations: number): void {
    expect(frames.length).toBeGreaterThan(permutations + 3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number(frame.meta["pValue"])).toBeGreaterThanOrEqual(0);
        expect(Number(frame.meta["pValue"])).toBeLessThanOrEqual(1);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("HSIC", () => {
    const input = mod.defaultInput as Input;

    it("matches an explicit centering-matrix oracle for the observed statistic", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames, input.permutations);
        const observedFrame = frames.find((frame) => frame.codeLineNumber === 3);
        expect(Number(observedFrame?.meta["observed"])).toBeCloseTo(
            reference(input.xs, input.ys, input.sigma),
            10,
        );
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["observed"])).toBeCloseTo(
            reference(input.xs, input.ys, input.sigma),
            10,
        );
    });

    it("builds one null value per permutation and a consistent p-value", () => {
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const nulls = frames
            .filter((frame) => frame.codeLineNumber === 5)
            .map((frame) => frame.entities.filter((entity) => entity.id.startsWith("null-")).length);
        expect(nulls[nulls.length - 1]).toBe(input.permutations);
        const observed = Number(final?.meta["observed"]);
        const bars = final?.entities.filter((entity) => entity.id.startsWith("null-")) ?? [];
        const exceed = bars.filter((entity) => Number(entity.value) >= observed).length;
        expect(Number(final?.meta["pValue"])).toBeCloseTo(exceed / input.permutations, 12);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
