/**
 * structure-tensor.test.ts - Independent Sobel and window accumulation, then
 * eigenvector residual checks against the reported orientation and
 * eigenvalues, plus degenerate-image behavior, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./structure-tensor";
import type { VisualFrame } from "@/types";

type Image = number[][];

const input = mod.defaultInput as { image: Image };

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

/** Independent tensor: Sobel gradients followed by explicit window sums. */
function oracleTensor(image: Image): { jxx: number[][]; jyy: number[][]; jxy: number[][] } {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const at = (r: number, c: number): number => image[clamp(r, 0, rows - 1)]?.[clamp(c, 0, cols - 1)] ?? 0;
    const gx: number[][] = [];
    const gy: number[][] = [];
    for (let r = 0; r < rows; r += 1) {
        const rowX: number[] = [];
        const rowY: number[] = [];
        for (let c = 0; c < cols; c += 1) {
            let sx = 0;
            let sy = 0;
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    const pixel = at(r + dr, c + dc);
                    const wx = dc === 0 ? 0 : dc * (dr === 0 ? 2 : 1);
                    const wy = dr === 0 ? 0 : dr * (dc === 0 ? 2 : 1);
                    sx += pixel * wx;
                    sy += pixel * wy;
                }
            }
            rowX.push(sx);
            rowY.push(sy);
        }
        gx.push(rowX);
        gy.push(rowY);
    }
    const jxx: number[][] = [];
    const jyy: number[][] = [];
    const jxy: number[][] = [];
    for (let r = 0; r < rows; r += 1) {
        const ax: number[] = [];
        const ay: number[] = [];
        const az: number[] = [];
        for (let c = 0; c < cols; c += 1) {
            let xx = 0;
            let yy = 0;
            let xy = 0;
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    const rr = clamp(r + dr, 0, rows - 1);
                    const cc = clamp(c + dc, 0, cols - 1);
                    const x = gx[rr]?.[cc] ?? 0;
                    const y = gy[rr]?.[cc] ?? 0;
                    xx += x * x;
                    yy += y * y;
                    xy += x * y;
                }
            }
            ax.push(xx);
            ay.push(yy);
            az.push(xy);
        }
        jxx.push(ax);
        jyy.push(ay);
        jxy.push(az);
    }
    return { jxx, jyy, jxy };
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

describe("Structure Tensor", () => {
    it("matches an independent Sobel and window accumulation", () => {
        const last = collect().at(-1)!;
        const expected = oracleTensor(input.image);
        expect(last.meta["jxx"]).toEqual(expected.jxx);
        expect(last.meta["jyy"]).toEqual(expected.jyy);
        expect(last.meta["jxy"]).toEqual(expected.jxy);
    });

    it("reports an eigenpair that satisfies J v = lambda v", () => {
        const last = collect().at(-1)!;
        const jxx = last.meta["jxx"] as number[][];
        const jyy = last.meta["jyy"] as number[][];
        const jxy = last.meta["jxy"] as number[][];
        const l1 = last.meta["l1"] as number[][];
        const l2 = last.meta["l2"] as number[][];
        const theta = last.meta["theta"] as number[][];
        const coherence = last.meta["coherence"] as number[][];
        for (let r = 0; r < jxx.length; r += 1) {
            for (let c = 0; c < (jxx[r]?.length ?? 0); c += 1) {
                const a = jxx[r]?.[c] ?? 0;
                const b = jyy[r]?.[c] ?? 0;
                const d = jxy[r]?.[c] ?? 0;
                const big = l1[r]?.[c] ?? 0;
                const small = l2[r]?.[c] ?? 0;
                const angle = theta[r]?.[c] ?? 0;
                expect(big).toBeGreaterThanOrEqual(small - 1e-9);
                expect(small).toBeGreaterThanOrEqual(-1e-9);
                expect(big + small).toBeCloseTo(a + b, 6);
                expect(big * small).toBeCloseTo(a * b - d * d, 6);
                const vx = Math.cos(angle);
                const vy = Math.sin(angle);
                expect(a * vx + d * vy).toBeCloseTo(big * vx, 6);
                expect(d * vx + b * vy).toBeCloseTo(big * vy, 6);
                const expectedCoherence = a + b > 1e-12 ? (big - small) / (big + small) : 0;
                expect(coherence[r]?.[c]).toBeCloseTo(expectedCoherence, 6);
            }
        }
    });

    it("marks a uniform image flat with zero coherence", () => {
        const image = Array.from({ length: 4 }, () => new Array<number>(4).fill(7));
        const last = collect({ image }).at(-1)!;
        const kind = (last.meta["kind"] as string[][]).flat();
        const coherence = (last.meta["coherence"] as number[][]).flat();
        expect(kind.every((entry) => entry === "flat")).toBe(true);
        expect(coherence.every((entry) => entry === 0)).toBe(true);
    });

    it("marks interior pixels of a vertical edge as edges", () => {
        const image = Array.from({ length: 5 }, () => [0, 0, 0, 9, 9, 9]);
        const last = collect({ image }).at(-1)!;
        const kind = last.meta["kind"] as string[][];
        expect(kind[2]?.[2]).toBe("edge");
        expect(kind[2]?.[4]).toBe("edge");
        const coherence = last.meta["coherence"] as number[][];
        expect(coherence[2]?.[2] ?? 0).toBeGreaterThan(0.9);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const rows = input.image.length;
        const cols = input.image[0]?.length ?? 0;
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(rows * cols);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
