/**
 * benders-decomposition.test.ts - Brute-force optimum, cut validity, bound
 * monotonicity, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./benders-decomposition";

const quad = (x1: number, x2: number): number => (x1 - 4) ** 2 + (x2 - 3) ** 2;
const sub1 = (x1: number, x2: number): number => Math.max(0, 10 - (x1 + x2));
const sub2 = (x1: number, x2: number): number => Math.max(0, 5 - (2 * x1 - x2));

function bruteForce(maxX: number): { cost: number; points: Array<[number, number]> } {
    let cost = Number.POSITIVE_INFINITY;
    const points: Array<[number, number]> = [];
    for (let x1 = 0; x1 <= maxX; x1 += 1) {
        for (let x2 = 0; x2 <= maxX; x2 += 1) {
            const value = quad(x1, x2) + sub1(x1, x2) + sub2(x1, x2);
            if (value < cost - 1e-12) {
                cost = value;
                points.length = 0;
                points.push([x1, x2]);
            } else if (Math.abs(value - cost) <= 1e-12) {
                points.push([x1, x2]);
            }
        }
    }
    return { cost, points };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Benders decomposition", () => {
    it("converges to the brute-force optimum", () => {
        const input = mod.defaultInput as { maxX: number; maxIterations: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = bruteForce(input.maxX);
        const final = frames[frames.length - 1]!.meta;
        expect(final["optimal"]).toBe(true);
        expect(Number(final["upperBound"])).toBeCloseTo(expected.cost, 9);
        const chosen: [number, number] = [Number(final["x1"]), Number(final["x2"])];
        expect(expected.points.some(([x1, x2]) => x1 === chosen[0] && x2 === chosen[1])).toBe(true);
    });

    it("keeps cuts valid and bounds monotone", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let previousLower = 0;
        let previousUpper = Number.POSITIVE_INFINITY;
        for (const frame of frames) {
            const theta = Number(frame.meta["theta"]);
            const s1 = Number(frame.meta["sub1"]);
            const s2 = Number(frame.meta["sub2"]);
            // Theta from the cuts is a lower bound on the subproblem cost at the same x.
            expect(theta).toBeLessThanOrEqual(s1 + s2 + 1e-9);
            const lower = Number(frame.meta["lowerBound"]);
            const upper = Number(frame.meta["upperBound"]);
            expect(lower).toBeGreaterThanOrEqual(previousLower - 1e-9);
            previousLower = lower;
            if (upper >= 0) {
                expect(upper).toBeLessThanOrEqual(previousUpper + 1e-9);
                previousUpper = upper;
                expect(lower).toBeLessThanOrEqual(upper + 1e-9);
            }
        }
    });

    it("references every pseudocode line during the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
