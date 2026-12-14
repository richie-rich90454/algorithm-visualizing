/**
 * setsketch.test.ts – Property checks for the SetSketch estimator.
 *
 * The oracle recomputes the median inversion independently from the register
 * array reported in the frames, and the estimator is checked against the exact
 * distinct count and for duplicate invariance.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./setsketch";

const BASE = 2;

const input = mod.defaultInput as { stream: number[]; registers: number };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function oracleEstimate(registers: number[]): number {
    const m = registers.length;
    const maxK = Math.min(24, Math.max(0, ...registers) + 2);
    const estimates: number[] = [];
    for (let k = 1; k <= maxK; k += 1) {
        const count = registers.filter((register) => register < k).length;
        if (count > 0 && count < m) {
            const n = Math.log(count / m) / Math.log(1 - BASE ** -k / m);
            if (Number.isFinite(n) && n > 0) {
                estimates.push(n);
            }
        }
    }
    if (estimates.length === 0) {
        return 0;
    }
    estimates.sort((a, b) => a - b);
    const middle = Math.floor(estimates.length / 2);
    return estimates.length % 2 === 1
        ? (estimates[middle] as number)
        : ((estimates[middle - 1] as number) + (estimates[middle] as number)) / 2;
}

describe("SetSketch", () => {
    it("reports an estimate consistent with its registers", () => {
        const last = drain().at(-1) as VisualFrame;
        const registers = last.meta.registerValues as number[];
        const estimate = last.meta.estimate as number;
        expect(estimate).toBeCloseTo(oracleEstimate(registers), 2);
    });

    it("stays within a factor of two of the exact distinct count", () => {
        const last = drain().at(-1) as VisualFrame;
        const estimate = last.meta.estimate as number;
        const exact = new Set(input.stream).size;
        expect(estimate).toBeGreaterThan(exact / 2);
        expect(estimate).toBeLessThan(exact * 2);
    });

    it("is invariant under repeated elements", () => {
        const once = drain({ stream: [7], registers: 16 }).at(-1) as VisualFrame;
        const many = drain({ stream: [7, 7, 7, 7], registers: 16 }).at(-1) as VisualFrame;
        expect(many.meta.registerValues).toEqual(once.meta.registerValues);
    });

    it("never decreases a register", () => {
        const frames = drain();
        const previous = new Array<number>(input.registers).fill(0);
        for (const frame of frames) {
            const current = frame.meta.registerValues as number[];
            current.forEach((value, index) => {
                expect(value).toBeGreaterThanOrEqual(previous[index] as number);
                previous[index] = value;
            });
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
