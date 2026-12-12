/**
 * marchenko-pastur-distribution.test.ts - Eigenpair residual oracle, trace
 * identity, density cross-check, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./marchenko-pastur-distribution";
import type { VisualFrame } from "@/types";

function density(x: number, gamma: number): number {
    if (x <= 0) return 0;
    const a = (1 - Math.sqrt(gamma)) ** 2;
    const b = (1 + Math.sqrt(gamma)) ** 2;
    if (x <= a || x >= b) return 0;
    return Math.sqrt((b - x) * (x - a)) / (2 * Math.PI * gamma * x);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
    });
}

describe("Marchenko-Pastur Distribution", () => {
    it("produces genuine eigenpairs of the reported covariance", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const covariance = final["covariance"] as number[][];
        const eigenvalues = final["eigenvalues"] as number[];
        const eigenvectors = final["eigenvectors"] as number[][];
        const p = covariance.length;
        expect(eigenvalues.length).toBe(p);
        expect(eigenvectors.length).toBe(p);
        for (let index = 0; index < p; index += 1) {
            const vector = eigenvectors[index]!;
            const lambda = eigenvalues[index]!;
            expect(lambda).toBeGreaterThan(-1e-9);
            for (let i = 0; i < p; i += 1) {
                const applied = covariance[i]!.reduce((sum, value, j) => sum + value * (vector[j] ?? 0), 0);
                expect(applied).toBeCloseTo(lambda * (vector[i] ?? 0), 7);
            }
        }
        const trace = covariance.reduce((sum, row, i) => sum + (row[i] ?? 0), 0);
        expect(eigenvalues.reduce((a, b) => a + b, 0)).toBeCloseTo(trace, 9);
        for (let i = 1; i < eigenvalues.length; i += 1) expect(eigenvalues[i]!).toBeGreaterThanOrEqual(eigenvalues[i - 1]!);
    });

    it("matches the closed-form density and accounts for every eigenvalue", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        const gamma = Number(final["gamma"]);
        const centers = final["centers"] as number[];
        const densities = final["densities"] as number[];
        const counts = final["counts"] as number[];
        const eigenvalues = final["eigenvalues"] as number[];
        for (let bin = 0; bin < centers.length; bin += 1) {
            expect(densities[bin]!).toBeCloseTo(density(centers[bin]!, gamma), 12);
        }
        expect(counts.reduce((a, b) => a + b, 0)).toBe(eigenvalues.length);
        expect(Number(final["atom"])).toBe(gamma > 1 ? 1 - 1 / gamma : 0);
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
