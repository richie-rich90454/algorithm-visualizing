/**
 * gumbel-copula.test.ts - Closed-form copula replay, dependence formulas, shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./gumbel-copula";
import type { VisualFrame } from "@/types";

interface Input {
    theta: number;
    grid: number;
}

function reference(u: number, v: number, theta: number): number {
    return Math.exp(-Math.pow(Math.pow(-Math.log(u), theta) + Math.pow(-Math.log(v), theta), 1 / theta));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe((mod.defaultInput as Input).grid);
        expect(frame.meta["cols"]).toBe((mod.defaultInput as Input).grid);
    });
}

describe("Gumbel Copula", () => {
    it("matches the closed-form copula on every grid cell", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const theta = Number(final["theta"]);
        const us = final["us"] as number[];
        const grid = final["grid"] as number[][];
        for (let r = 0; r < us.length; r += 1) {
            for (let c = 0; c < us.length; c += 1) {
                expect(grid[r]![c]!).toBeCloseTo(reference(us[c]!, us[r]!, theta), 10);
            }
        }
    });

    it("is exchangeable, monotone, and consistent with tau and tail dependence", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        const theta = Number(final["theta"]);
        const us = final["us"] as number[];
        const grid = final["grid"] as number[][];
        for (let r = 0; r < us.length; r += 1) {
            for (let c = 0; c < us.length; c += 1) {
                expect(grid[r]![c]!).toBeCloseTo(grid[c]![r]!, 12);
                expect(grid[r]![c]!).toBeGreaterThanOrEqual(0);
                expect(grid[r]![c]!).toBeLessThanOrEqual(1);
                if (r > 0) expect(grid[r]![c]!).toBeGreaterThanOrEqual(grid[r - 1]![c]!);
                if (c > 0) expect(grid[r]![c]!).toBeGreaterThanOrEqual(grid[r]![c - 1]!);
            }
        }
        expect(Number(final["tau"])).toBeCloseTo(1 - 1 / theta, 12);
        expect(Number(final["tailDependence"])).toBeCloseTo(2 - Math.pow(2, 1 / theta), 12);
        expect(Number(final["tau"])).toBeGreaterThan(0);
        expect(Number(final["tailDependence"])).toBeGreaterThan(0);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
