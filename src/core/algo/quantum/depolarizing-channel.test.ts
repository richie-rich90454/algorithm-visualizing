/**
 * depolarizing-channel.test.ts - Independent Bloch-to-matrix reconstruction,
 * trace, positivity, purity, contraction, frame shape, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./depolarizing-channel";
import type { VisualFrame } from "@/types";

type Vector = [number, number, number];

function norm(vector: Vector): number {
    return Math.sqrt(vector[0] ** 2 + vector[1] ** 2 + vector[2] ** 2);
}

/** Rebuild the density matrix independently from the Bloch vector. */
function matrix(vector: Vector): { re: number[][]; im: number[][] } {
    const [x, y, z] = vector;
    return {
        re: [
            [(1 + z) / 2, x / 2],
            [x / 2, (1 - z) / 2],
        ],
        im: [
            [0, -y / 2],
            [y / 2, 0],
        ],
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(5);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(5);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("DepolarizingChannel", () => {
    const input = mod.defaultInput as { theta: number; phi: number; probabilities: number[] };

    it("keeps the matrix consistent with the Bloch vector and the trace equal to one", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        for (const frame of frames) {
            const bloch = frame.meta["bloch"] as Vector;
            const expected = matrix(bloch);
            const actualRe = frame.meta["matrixRe"] as number[][];
            const actualIm = frame.meta["matrixIm"] as number[][];
            for (let i = 0; i < 2; i += 1) {
                for (let j = 0; j < 2; j += 1) {
                    expect(actualRe[i]?.[j]).toBeCloseTo(expected.re[i]?.[j] ?? 0, 12);
                    expect(actualIm[i]?.[j]).toBeCloseTo(expected.im[i]?.[j] ?? 0, 12);
                }
            }
            const trace = (expected.re[0]?.[0] ?? 0) + (expected.re[1]?.[1] ?? 0);
            expect(trace).toBeCloseTo(1, 12);
            expect(Number(frame.meta["trace"])).toBeCloseTo(1, 12);
            const eigen = frame.meta["eigenvalues"] as number[];
            expect(eigen[0]).toBeCloseTo((1 + norm(bloch)) / 2, 12);
            expect(eigen[1]).toBeCloseTo((1 - norm(bloch)) / 2, 12);
            expect(eigen[1]).toBeGreaterThanOrEqual(-1e-12);
            expect(Number(frame.meta["purity"])).toBeCloseTo((1 + norm(bloch) ** 2) / 2, 12);
        }
    });

    it("contracts the Bloch vector by exactly one minus p", () => {
        const frames = [...mod.run(input)];
        const setup = frames[0] as VisualFrame;
        const initial = setup.meta["bloch"] as Vector;
        for (const p of input.probabilities) {
            const matching = frames.filter(
                (frame) =>
                    Number(frame.meta["p"]) === p &&
                    ["scale", "mix", "check"].includes(String(frame.meta["phase"])),
            );
            expect(matching.length).toBe(3);
            for (const frame of matching) {
                const bloch = frame.meta["bloch"] as Vector;
                for (let i = 0; i < 3; i += 1) {
                    expect(bloch[i]).toBeCloseTo(initial[i] * (1 - p), 12);
                }
            }
        }
        const final = (frames[frames.length - 1] as VisualFrame).meta;
        const last = final["bloch"] as Vector;
        expect(norm(last)).toBeCloseTo(0, 12);
        expect(Number(final["purity"])).toBeCloseTo(0.5, 12);
    });

    it("never increases purity as p grows", () => {
        const frames = [...mod.run(input)];
        const checks = frames.filter((frame) => frame.meta["phase"] === "check");
        expect(checks.length).toBe(input.probabilities.length);
        for (let i = 1; i < checks.length; i += 1) {
            expect(Number(checks[i]?.meta["purity"])).toBeLessThanOrEqual(
                Number(checks[i - 1]?.meta["purity"]) + 1e-12,
            );
        }
        for (const frame of checks) {
            expect(frame.meta["traceOk"]).toBe(true);
            expect(frame.meta["positive"]).toBe(true);
        }
    });

    it("produces identical frames on repeated runs", () => {
        expect(JSON.stringify([...mod.run(input)])).toBe(JSON.stringify([...mod.run(input)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(3 + 3 * input.probabilities.length + 1);
        expect(generator.next().done).toBe(true);
    });
});
