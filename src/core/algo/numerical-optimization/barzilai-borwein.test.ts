/** barzilai-borwein.test.ts - Secant property, brute-force minimum, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./barzilai-borwein";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(5);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("barzilai-borwein", () => {
    it("converges to the minimizer of the quadratic", () => {
        for (const input of [
            { x0: 3, x1: 3, a: 1, b: 10, iterations: 30 },
            { x0: -4, x1: 2, a: 2, b: 5, iterations: 40 },
            { x0: 0.5, x1: -0.5, a: 1, b: 1, iterations: 20 },
        ]) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const final = frames[frames.length - 1]!.meta;
            const point = final["x"] as number[];
            expect(Math.abs(point[0]!)).toBeLessThan(1e-4);
            expect(Math.abs(point[1]!)).toBeLessThan(1e-4);
        }
    });

    it("honors the BB secant relation whenever s dot y is positive", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Map<number, number>();
        const secant = new Map<number, { sDotS: number; sDotY: number; fallback: boolean }>();
        for (const frame of frames) {
            const iteration = Number(frame.meta["iteration"]);
            if (frame.codeLineNumber === 2) used.set(iteration, Number(frame.meta["alpha"]));
            if (frame.codeLineNumber === 5 && typeof frame.meta["sDotS"] === "number") {
                secant.set(iteration, {
                    sDotS: Number(frame.meta["sDotS"]),
                    sDotY: Number(frame.meta["sDotY"]),
                    fallback: frame.meta["fallback"] === true,
                });
            }
        }
        let checked = 0;
        for (const [iteration, data] of secant) {
            if (data.fallback || data.sDotY <= 1e-12) continue;
            const alpha = used.get(iteration + 1);
            if (alpha === undefined) continue;
            expect(alpha * data.sDotY).toBeCloseTo(data.sDotS, 6);
            checked += 1;
        }
        expect(checked).toBeGreaterThan(3);
    });

    it("reaches an objective no worse than a brute-force grid minimum", () => {
        const a = 1;
        const b = 10;
        let gridMin = Infinity;
        for (let x = -4; x <= 4; x += 0.25) {
            for (let y = -4; y <= 4; y += 0.25) {
                gridMin = Math.min(gridMin, 0.5 * (a * x * x + b * y * y));
            }
        }
        const frames = [...mod.run({ x0: 3, x1: 3, a, b, iterations: 20 })];
        const finalF = Number(frames[frames.length - 1]!.meta["f"]);
        expect(finalF).toBeLessThanOrEqual(gridMin + 1e-6);
    });

    it("reports the iteration count it actually ran", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const moves = frames.filter((frame) => frame.codeLineNumber === 2).length;
        const finalIteration = Number(frames[frames.length - 1]!.meta["iteration"]);
        expect(finalIteration).toBe(moves);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const second = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
