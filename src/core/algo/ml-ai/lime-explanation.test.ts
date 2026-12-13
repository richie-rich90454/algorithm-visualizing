/**
 * lime-explanation.test.ts - Independent weighted-ridge refit from the recorded
 * perturbations, kernel-weight check, determinism, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lime-explanation";
import type { VisualFrame } from "@/types";

/** Independent Gauss-Jordan solver used only by the test oracle. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, r) => [...row, rhs[r] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const tmp = a[col];
        a[col] = a[pivot] ?? [];
        a[pivot] = tmp ?? [];
        const diag = a[col]?.[col] ?? 0;
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = (a[row]?.[col] ?? 0) / diag;
            for (let k = col; k <= n; k += 1) {
                const target = a[row] ?? [];
                target[k] = (target[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
            }
        }
    }
    return Array.from({ length: n }, (_, i) => (a[i]?.[n] ?? 0) / (a[i]?.[i] ?? 1));
}

function checkFrames(frames: VisualFrame[], features: number): void {
    expect(frames.length).toBeGreaterThan(4);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(features);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    const expected = new Set(mod.pseudocode?.map((_, index) => index) ?? []);
    expect(lines).toEqual(expected);
}

describe("LIME Explanation", () => {
    it("refits the weighted ridge surrogate from the recorded samples", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 4);
        const meta = frames[frames.length - 1]?.meta ?? {};
        const masks = meta["masksFlat"] as number[];
        const predictions = meta["predictions"] as number[];
        const weights = meta["weights"] as number[];
        const d = Number(meta["d"]);
        const ridge = Number(meta["ridge"]);
        const sigma = Number(meta["sigma"]);
        const samples = Number(meta["samples"]);
        expect(masks.length).toBe(samples * d);
        expect(predictions.length).toBe(samples);

        const dim = d + 1;
        const normal = Array.from({ length: dim }, () => Array<number>(dim).fill(0));
        const rhs = Array<number>(dim).fill(0);
        for (let s = 0; s < samples; s += 1) {
            const row = [1, ...masks.slice(s * d, s * d + d)];
            const weight = weights[s] ?? 0;
            const target = predictions[s] ?? 0;
            const hamming = row.slice(1).reduce((sum, bit) => sum + (bit === 1 ? 0 : 1), 0);
            expect(weight).toBeCloseTo(Math.exp(-hamming / (sigma * sigma)), 12);
            for (let j = 0; j < dim; j += 1) {
                rhs[j] += weight * row[j]! * target;
                for (let k = 0; k < dim; k += 1) {
                    normal[j]![k] += weight * row[j]! * row[k]!;
                }
            }
        }
        for (let j = 0; j < dim; j += 1) {
            normal[j]![j] += ridge;
        }
        const expected = solve(normal, rhs).slice(1);
        const actual = meta["coefficients"] as number[];
        for (let i = 0; i < d; i += 1) {
            expect(actual[i]).toBeCloseTo(expected[i]!, 8);
        }
    });

    it("is reproducible for a fixed seed and changes with the seed", () => {
        const a = [...mod.run({ seed: 5, samples: 20 })];
        const b = [...mod.run({ seed: 5, samples: 20 })];
        const c = [...mod.run({ seed: 6, samples: 20 })];
        expect(a.at(-1)?.meta["masksFlat"]).toEqual(b.at(-1)?.meta["masksFlat"]);
        expect(a.at(-1)?.meta["masksFlat"]).not.toEqual(c.at(-1)?.meta["masksFlat"]);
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
