/**
 * neyman-smooth-test.test.ts - Explicit Legendre oracle, decisions, shape.
 */

import { describe, expect, it } from "vitest";
import mod, { smoothStatistic } from "./neyman-smooth-test";
import type { VisualFrame } from "@/types";

/** Explicit Legendre polynomials, independent of the module's recurrence. */
function legendre(z: number, order: number): number {
    if (order === 1) return z;
    if (order === 2) return (3 * z * z - 1) / 2;
    if (order === 3) return (5 * z ** 3 - 3 * z) / 2;
    if (order === 4) return (35 * z ** 4 - 30 * z * z + 3) / 8;
    return 0;
}

function reference(values: number[], k: number): { components: number[]; statistic: number } {
    const components: number[] = [];
    for (let j = 1; j <= k; j += 1) {
        let sum = 0;
        for (const value of values) {
            sum += Math.sqrt(2 * j + 1) * legendre(2 * value - 1, j);
        }
        components.push(sum / Math.sqrt(values.length));
    }
    return {
        components,
        statistic: components.reduce((total, component) => total + component * component, 0),
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(11);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

describe("Neyman Smooth Test", () => {
    it("matches explicit Legendre polynomials", () => {
        const values = [0.05, 0.2, 0.35, 0.5, 0.62, 0.75, 0.88, 0.95];
        const expected = reference(values, 4);
        const actual = smoothStatistic(values, 4);
        actual.components.forEach((component, index) => {
            expect(component).toBeCloseTo(expected.components[index]!, 12);
        });
        expect(actual.statistic).toBeCloseTo(expected.statistic, 12);
    });

    it("retains uniformity for a regular grid", () => {
        const values = Array.from({ length: 40 }, (_, index) => (index + 0.5) / 40);
        const frames = [...mod.run({ values, k: 4 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(Number(final.meta["statistic"])).toBeLessThan(Number(final.meta["critical"]));
        expect(Boolean(final.meta["reject"])).toBe(false);
    });

    it("rejects a sample piled toward zero", () => {
        const values = Array.from({ length: 40 }, (_, index) => ((index + 0.5) / 40) ** 2);
        const frames = [...mod.run({ values, k: 4 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(Number(final.meta["statistic"])).toBeGreaterThan(Number(final.meta["critical"]));
        expect(Boolean(final.meta["reject"])).toBe(true);
    });

    it("rejects the default triangular sample", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(Boolean(frames[frames.length - 1]?.meta["reject"])).toBe(true);
    });

    it("is deterministic for a fixed seed", () => {
        const a = [...mod.run({ n: 60, k: 3, seed: 5 })];
        const b = [...mod.run({ n: 60, k: 3, seed: 5 })];
        expect(a[a.length - 1]?.meta["components"]).toEqual(b[b.length - 1]?.meta["components"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(11);
        expect(generator.next().done).toBe(true);
    });
});
