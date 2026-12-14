/**
 * berksons-paradox.test.ts - Independent collider-bias oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./berksons-paradox";
import type { VisualFrame } from "@/types";

interface Input {
    counts: number[][];
}

function covariance(counts: number[][]): number {
    const total = counts.flat().reduce((acc, value) => acc + value, 0);
    const pA = ((counts[1]?.[0] ?? 0) + (counts[1]?.[1] ?? 0)) / total;
    const pB = ((counts[0]?.[1] ?? 0) + (counts[1]?.[1] ?? 0)) / total;
    const pAB = (counts[1]?.[1] ?? 0) / total;
    return pAB - pA * pB;
}

function oracle(input: Input) {
    const survivors = [
        [0, input.counts[0]?.[1] ?? 0],
        [input.counts[1]?.[0] ?? 0, input.counts[1]?.[1] ?? 0],
    ];
    return { survivors, covariance: covariance(survivors) };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

describe("Berkson's Paradox", () => {
    it("matches an independent collider-bias oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracle(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["covariance"])).toBeCloseTo(expected.covariance, 10);
        expect(Number(final?.["populationCovariance"])).toBeCloseTo(0, 10);
        expect(Number(final?.["covariance"])).toBeLessThan(0);
    });

    it("leaves the population covariance untouched by the selection rule", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)][0]?.meta;
        expect(Number(first?.["populationCovariance"])).toBeCloseTo(covariance(input.counts), 10);
    });

    it("keeps the survivor table consistent with the selection rule", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const recount = frames[2]?.meta["survivors"] as number[][];
        expect(recount).toEqual(oracle(input).survivors);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
