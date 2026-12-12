/**
 * generalized-estimating-equations.test.ts - Independent score-equation
 * residual check, working-correlation bounds, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./generalized-estimating-equations";
import type { VisualFrame } from "@/types";

interface Input {
    clusters: number[][];
    outcomes: number[];
    beta0: number[];
    iterations: number;
}

/** Closed-form inverse of an exchangeable correlation matrix. */
function exchangeableInverse(size: number, alpha: number): number[][] {
    const a = 1 / (1 - alpha);
    const b = -alpha / ((1 - alpha) * (1 + (size - 1) * alpha));
    return Array.from({ length: size }, (_, i) =>
        Array.from({ length: size }, (_, j) => (i === j ? a + b : b)),
    );
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(20);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Generalized Estimating Equations", () => {
    it("solves the quasi-score equations at the reported coefficients", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const beta = final["beta"] as number[];
        const alpha = Number(final["alpha"]);
        const xs = input.clusters.flat();
        const svec = xs.map((x) => {
            const mu = 1 / (1 + Math.exp(-(beta[0]! + beta[1]! * x)));
            return Math.sqrt(mu * (1 - mu));
        });
        const residual = xs.map((x, index) => {
            const mu = 1 / (1 + Math.exp(-(beta[0]! + beta[1]! * x)));
            return ((input.outcomes[index] ?? 0) - mu) / svec[index]!;
        });
        const score = [0, 0];
        let offset = 0;
        for (const cluster of input.clusters) {
            const size = cluster.length;
            const rInv = exchangeableInverse(size, alpha);
            for (let j = 0; j < size; j += 1) {
                const rj = rInv[j]!.reduce((sum, value, k) => sum + value * (residual[offset + k] ?? 0), 0);
                const scale = svec[offset + j]!;
                score[0] = (score[0] ?? 0) + scale * rj;
                score[1] = (score[1] ?? 0) + cluster[j]! * scale * rj;
            }
            offset += size;
        }
        expect(Math.abs(score[0] ?? 0)).toBeLessThan(1e-6);
        expect(Math.abs(score[1] ?? 0)).toBeLessThan(1e-6);
    });

    it("recovers a positive slope and a bounded working correlation", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        const beta = final["beta"] as number[];
        const alpha = Number(final["alpha"]);
        const se = final["se"] as number[];
        expect(beta[1]!).toBeGreaterThan(0);
        expect(alpha).toBeGreaterThanOrEqual(-0.15);
        expect(alpha).toBeLessThanOrEqual(0.6);
        expect(se[1]!).toBeGreaterThan(0);
        expect(Number.isFinite(se[1]!)).toBe(true);
    });

    it("draws fitted means that match the logistic link", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        const beta = final.meta["beta"] as number[];
        for (const entity of final.entities) {
            if (entity.metadata["col"] !== 2 || entity.metadata["row"] === 12) continue;
            const row = Number(entity.metadata["row"]);
            const x = Number(final.entities.find((e) => e.metadata["row"] === row && e.metadata["col"] === 0)?.value);
            const expected = Math.min(1 - 1e-9, Math.max(1e-9, 1 / (1 + Math.exp(-(beta[0]! + beta[1]! * x)))));
            expect(Number(entity.value)).toBeCloseTo(expected, 9);
        }
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
