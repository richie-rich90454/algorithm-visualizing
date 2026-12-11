import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./slic-superpixels";

function framesOf(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        covered.add(frame.codeLineNumber!);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
    });
    expect([...covered].sort((a, b) => a - b)).toEqual(module.pseudocode!.map((_, i) => i));
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

describe("SLIC Superpixels", () => {
    it("terminates with well-formed frames covering every pseudocode line", () => {
        checkFrames(framesOf(module.defaultInput));
    });

    it("assigns each pixel to the nearest center inside its window", () => {
        const { image, m } = module.defaultInput as { image: number[][]; m: number };
        const frames = framesOf(module.defaultInput);
        const assignFrames = frames.filter((f) => f.codeLineNumber === 4);
        expect(assignFrames.length).toBeGreaterThan(0);
        for (const frame of assignFrames) {
            const s = frame.meta.s as number;
            const centers = frame.meta.centers as number[][];
            const labels = frame.meta.labels as number[][];
            for (let r = 0; r < image.length; r += 1) {
                for (let c = 0; c < image[0]!.length; c += 1) {
                    let best = Infinity;
                    let bestK = -1;
                    centers.forEach((center, k) => {
                        const [cr, cc, cv] = center as [number, number, number];
                        if (r < Math.floor(cr - s) || r > Math.ceil(cr + s)) return;
                        if (c < Math.floor(cc - s) || c > Math.ceil(cc + s)) return;
                        const dI = image[r]![c]! - cv;
                        const d = dI * dI + (m / s) ** 2 * ((c - cc) ** 2 + (r - cr) ** 2);
                        if (d < best) {
                            best = d;
                            bestK = k;
                        }
                    });
                    expect(labels[r]![c]).toBe(bestK);
                }
            }
        }
    });

    it("recomputes each non-empty center as the mean of its pixels", () => {
        const { image } = module.defaultInput as { image: number[][] };
        const frames = framesOf(module.defaultInput);
        const updateFrames = frames.filter((f) => f.codeLineNumber === 6);
        expect(updateFrames.length).toBeGreaterThan(0);
        for (const frame of updateFrames) {
            const centers = frame.meta.centers as number[][];
            const labels = frame.meta.labels as number[][];
            centers.forEach((center, k) => {
                let row = 0;
                let col = 0;
                let value = 0;
                let count = 0;
                for (let r = 0; r < labels.length; r += 1) {
                    for (let c = 0; c < labels[0]!.length; c += 1) {
                        if (labels[r]![c] !== k) continue;
                        row += r;
                        col += c;
                        value += image[r]![c]!;
                        count += 1;
                    }
                }
                if (count === 0) return;
                expect(center![0]).toBeCloseTo(row / count, 5);
                expect(center![1]).toBeCloseTo(col / count, 5);
                expect(center![2]).toBeCloseTo(value / count, 5);
            });
        }
    });

    it("labels every pixel and is deterministic", () => {
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const labels = last.meta.labels as number[][];
        for (const row of labels) for (const label of row) expect(label).toBeGreaterThanOrEqual(0);
        expect(JSON.stringify(framesOf(module.defaultInput))).toBe(
            JSON.stringify(framesOf(module.defaultInput)),
        );
    });
});
