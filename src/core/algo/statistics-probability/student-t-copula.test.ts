/**
 * student-t-copula.test.ts - t CDF oracle, tail dependence, shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { tCdf } from "./student-t-copula";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(["grid", "point", "array"]).toContain(frame.layout);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

describe("Student-t Copula", () => {
    it("matches the closed-form t CDF for one and two degrees of freedom", () => {
        for (const t of [-2, -0.5, 0, 0.3, 1.5]) {
            expect(tCdf(t, 1)).toBeCloseTo(0.5 + Math.atan(t) / Math.PI, 10);
            expect(tCdf(t, 2)).toBeCloseTo(0.5 + t / (2 * Math.sqrt(2 + t * t)), 10);
        }
    });

    it("matches the theoretical tail dependence and recovers Kendall's tau", () => {
        const input = { rho: 0.5, nu: 4, samples: 2000, seed: 11 };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const theory = Number(final.meta["tailTheory"]);
        const expected = 2 * tCdf(-Math.sqrt((5 * (1 - 0.5)) / 1.5), 5);
        expect(theory).toBeCloseTo(expected, 10);
        expect(Math.abs(Number(final.meta["tau"]) - (2 / Math.PI) * Math.asin(0.5))).toBeLessThan(
            0.04,
        );
        const tailFrame = frames.find((frame) => frame.meta["phase"] === "tail")!;
        const exceedFraction = Number(tailFrame.meta["exceed"]) / input.samples;
        expect(exceedFraction).toBeGreaterThan(0.08);
        expect(exceedFraction).toBeLessThan(0.12);
        expect(Number(tailFrame.meta["tailEmpirical"])).toBeGreaterThan(0);
        expect(Number(tailFrame.meta["tailEmpirical"])).toBeLessThan(1);
    });

    it("raises tail dependence with correlation and lowers it with more degrees of freedom", () => {
        const low = [...mod.run({ rho: 0.2, nu: 4, samples: 200, seed: 1 })];
        const high = [...mod.run({ rho: 0.8, nu: 4, samples: 200, seed: 1 })];
        const heavy = [...mod.run({ rho: 0.5, nu: 3, samples: 200, seed: 1 })];
        const light = [...mod.run({ rho: 0.5, nu: 20, samples: 200, seed: 1 })];
        const last = (frames: VisualFrame[]) => Number(frames[frames.length - 1]?.meta["tailTheory"]);
        expect(last(high)).toBeGreaterThan(last(low));
        expect(last(heavy)).toBeGreaterThan(last(light));
    });

    it("maps every pair into the open unit square", () => {
        const frames = [...mod.run({ rho: 0.3, nu: 5, samples: 300, seed: 4 })];
        checkFrames(frames);
        const uniformFrame = frames[5]!;
        for (const entity of uniformFrame.entities) {
            expect(entity.x).toBeGreaterThan(0);
            expect(entity.x).toBeLessThan(1);
            expect(entity.y).toBeGreaterThan(0);
            expect(entity.y).toBeLessThan(1);
        }
    });

    it("is deterministic for a fixed seed", () => {
        const input = { rho: 0.5, nu: 4, samples: 500, seed: 9 };
        const a = [...mod.run(input)];
        const b = [...mod.run(input)];
        expect(a[a.length - 1]?.meta["tailEmpirical"]).toBe(b[b.length - 1]?.meta["tailEmpirical"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
