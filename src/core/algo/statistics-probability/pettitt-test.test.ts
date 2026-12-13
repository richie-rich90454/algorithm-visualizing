/**
 * pettitt-test.test.ts - Independent O(n^3) reference, frame contract, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./pettitt-test";
import type { VisualFrame } from "@/types";

function sign(a: number, b: number): number {
    return a > b ? 1 : a < b ? -1 : 0;
}

/** Direct definition: U_t is the signed sum over every straddling pair. */
function reference(series: number[]): { trail: number[]; maxAbs: number; changePoint: number } {
    const trail: number[] = [];
    let maxAbs = 0;
    let changePoint = -1;
    for (let t = 1; t < series.length; t += 1) {
        let u = 0;
        for (let i = 0; i < t; i += 1) {
            for (let j = t; j < series.length; j += 1) {
                u += sign(series[i] ?? 0, series[j] ?? 0);
            }
        }
        trail.push(u);
        if (Math.abs(u) > maxAbs) {
            maxAbs = Math.abs(u);
            changePoint = t;
        }
    }
    return { trail, maxAbs, changePoint };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Pettitt Change Point Test", () => {
    it("matches the direct double-sum statistic at every split", () => {
        const input = { series: [1.2, 1.5, 1.1, 1.8, 1.4, 4.9, 5.3, 5.0, 5.6, 5.2] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input.series);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["maxAbs"])).toBe(expected.maxAbs);
        expect(Number(final?.["changePoint"])).toBe(expected.changePoint);
        const trail = final?.["trail"] as number[];
        expect(trail).toEqual(expected.trail);
    });

    it("places the change point on the planted shift", () => {
        const frames = [...mod.run({ series: [1, 1, 1, 1, 9, 9, 9, 9] })];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["changePoint"])).toBe(4);
    });

    it("computes the exponential p-value approximation", () => {
        const input = { series: [1, 2, 3, 8, 9, 10] };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const k = Number(final?.["maxAbs"]);
        const n = input.series.length;
        const expected = Math.min(1, 2 * Math.exp((-6 * k * k) / (n * n * n + n * n)));
        expect(Number(final?.["pValue"])).toBeCloseTo(expected, 12);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        const frames = [...generator];
        checkFrames(frames);
        expect(generator.next().done).toBe(true);
    });
});
