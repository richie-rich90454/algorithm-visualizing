/** cournot-competition.test.ts - Closed-form Nash oracle, consistency, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./cournot-competition";
import type { VisualFrame } from "@/types";

interface Params {
    a: number;
    b: number;
    c: number;
    q1: number;
    q2: number;
    iterations: number;
}

/** Independent sequential best-response iteration. */
function reference(p: Params): { q1: number; q2: number } {
    let q1 = p.q1;
    let q2 = p.q2;
    for (let i = 0; i < p.iterations; i += 1) {
        q1 = Math.max(0, (p.a - p.c - p.b * q2) / (2 * p.b));
        q2 = Math.max(0, (p.a - p.c - p.b * q1) / (2 * p.b));
    }
    return { q1, q2 };
}

function checkFrames(frames: VisualFrame[], p: { a: number; b: number; c: number }): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(5);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const q1 = Number(frame.meta["q1"]);
        const q2 = Number(frame.meta["q2"]);
        const price = Number(frame.meta["price"]);
        expect(price).toBeCloseTo(Math.max(0, p.a - p.b * (q1 + q2)), 9);
        expect(Number(frame.meta["profit1"])).toBeCloseTo((price - p.c) * q1, 9);
        expect(Number(frame.meta["profit2"])).toBeCloseTo((price - p.c) * q2, 9);
    });
}

describe("CournotCompetition", () => {
    it("converges to the closed-form Cournot-Nash equilibrium", () => {
        const params = mod.defaultInput as Params;
        const frames = [...mod.run(params)];
        checkFrames(frames, params);
        const expected = reference(params);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["q1"])).toBeCloseTo(expected.q1, 9);
        expect(Number(meta?.["q2"])).toBeCloseTo(expected.q2, 9);
        expect(Number(meta?.["q1"])).toBeCloseTo(30, 3);
        expect(Number(meta?.["q2"])).toBeCloseTo(30, 3);
        expect(Number(meta?.["price"])).toBeCloseTo(40, 2);
        expect(Number(meta?.["profit1"])).toBeCloseTo(900, 1);
        expect(Number(meta?.["profit2"])).toBeCloseTo(900, 1);
        expect(meta?.["nash"]).toBeCloseTo(30, 12);
    });

    it("matches the equilibrium formula for other parameters", () => {
        for (const [a, b, c] of [
            [60, 2, 5],
            [120, 0.5, 20],
            [30, 1, 0],
        ] as Array<[number, number, number]>) {
            const frames = [...mod.run({ a, b, c, q1: 0, q2: 0, iterations: 24 })];
            checkFrames(frames, { a, b, c });
            const meta = frames[frames.length - 1]?.meta;
            expect(Number(meta?.["q1"])).toBeCloseTo((a - c) / (3 * b), 6);
            expect(Number(meta?.["q2"])).toBeCloseTo((a - c) / (3 * b), 6);
        }
    });

    it("produces identical frames on repeated runs", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
