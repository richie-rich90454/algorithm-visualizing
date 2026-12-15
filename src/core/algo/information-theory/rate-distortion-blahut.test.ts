/**
 * rate-distortion-blahut.test.ts - Independent binary-entropy oracle for the
 * rate-distortion curve, channel stochasticity, slope monotonicity, frame
 * shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rate-distortion-blahut";

interface Input {
    source: number[];
    distortion: number[][];
    slope: number;
    iterations: number;
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function binaryEntropy(d: number): number {
    if (d <= 0 || d >= 1) return 0;
    return -d * Math.log2(d) - (1 - d) * Math.log2(1 - d);
}

function finalMeta(frames: VisualFrame[], key: string): number {
    return (frames.at(-1)?.meta[key] as number) ?? 0;
}

function atSlope(slope: number): VisualFrame[] {
    return collect({ ...input, slope, iterations: 40 });
}

describe("Rate-distortion (Blahut)", () => {
    it("lands on the binary entropy curve R(D) = 1 - H(D)", () => {
        for (const slope of [-3, -1, 1, 3]) {
            const frames = atSlope(slope);
            const d = finalMeta(frames, "distortion");
            const r = finalMeta(frames, "rate");
            expect(d).toBeGreaterThanOrEqual(0);
            expect(d).toBeLessThanOrEqual(1 + 1e-9);
            expect(r).toBeGreaterThanOrEqual(-1e-9);
            expect(Math.abs(r - (1 - binaryEntropy(d)))).toBeLessThan(5e-3);
        }
    });

    it("keeps the uniform channel at slope zero, giving D = 1/2 and R = 0", () => {
        const frames = atSlope(0);
        expect(finalMeta(frames, "distortion")).toBeCloseTo(0.5, 10);
        expect(finalMeta(frames, "rate")).toBeCloseTo(0, 10);
    });

    it("moves toward lower distortion as the slope becomes more negative", () => {
        const low = finalMeta(atSlope(-3), "distortion");
        const mid = finalMeta(atSlope(-1), "distortion");
        const high = finalMeta(atSlope(1), "distortion");
        expect(low).toBeLessThan(mid);
        expect(mid).toBeLessThan(high);
    });

    it("keeps every channel row and the marginals stochastic", () => {
        const frames = atSlope(-1);
        const q = frames.at(-1)?.meta["q"] as number[][];
        const qj = frames.at(-1)?.meta["qj"] as number[];
        for (const row of q) expect(row.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 10);
        expect(qj.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 10);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength((input.source.length + 1) * input.distortion.length);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_line, index) => index));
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
