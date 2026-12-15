/**
 * influence-functions.test.ts - Independent normal-equation and refit oracle,
 * the exact leverage identity, ranking agreement, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./influence-functions";
import type { VisualFrame } from "@/types";

interface Input {
    xs: number[];
    ys: number[];
    probeX: number;
    probeY: number;
}

function checkFrames(frames: VisualFrame[]): void {
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Influence functions", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent Newton-step computation", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;
        const n = input.xs.length;
        let sxx = 0;
        let sxy = 0;
        for (let i = 0; i < n; i += 1) {
            sxx += input.xs[i]! ** 2;
            sxy += input.xs[i]! * input.ys[i]!;
        }
        const slope = sxy / sxx;
        const hessian = sxx / n;
        const exact: number[] = [];
        input.xs.forEach((x, i) => {
            const residual = slope * x - input.ys[i]!;
            const estimate = input.probeX * ((residual * x) / hessian / n);
            expect((final["influence"] as number[])[i]).toBeCloseTo(estimate, 12);
            const refit = (sxy - x * input.ys[i]!) / (sxx - x * x);
            exact.push((refit - slope) * input.probeX);
            expect((final["exactChanges"] as number[])[i]).toBeCloseTo(exact.at(-1)!, 10);
        });
    });

    it("obeys the exact leverage correction and keeps the ranking", () => {
        const final = [...mod.run(input)].at(-1)!.meta;
        const influence = final["influence"] as number[];
        const exact = final["exactChanges"] as number[];
        const leverages = final["leverages"] as number[];
        influence.forEach((estimate, i) => {
            expect(leverages[i]!).toBeGreaterThan(0);
            expect(leverages[i]!).toBeLessThan(1);
            expect(exact[i]!).toBeCloseTo(estimate / (1 - leverages[i]!), 10);
            expect(Math.sign(exact[i]!)).toBe(Math.sign(estimate));
            expect(Math.abs(exact[i]!)).toBeGreaterThanOrEqual(Math.abs(estimate) - 1e-12);
        });
        const rank = (values: number[]) =>
            values.map((value, i) => ({ value: Math.abs(value), i }))
                .sort((a, b) => b.value - a.value)
                .map((entry) => entry.i);
        expect(rank(influence)).toEqual(rank(exact));
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
