/**
 * kpss-test.test.ts - Independent recomputation of residuals, Bartlett
 * long-run variance, and the LM statistic; decision, frame, and determinism
 * checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./kpss-test";
import type { VisualFrame } from "@/types";

interface Case {
    values: number[];
    mode: "level" | "trend";
    bandwidth?: number;
}

/** Straightforward two-pass reference implementation. */
function reference(input: Case) {
    const { values, mode } = input;
    const n = values.length;
    const bandwidth = input.bandwidth ?? Math.max(1, Math.floor(4 * Math.pow(n / 100, 2 / 9)));
    const residuals = new Array<number>(n).fill(0);
    if (mode === "level") {
        const mean = values.reduce((a, b) => a + b, 0) / n;
        for (let t = 0; t < n; t += 1) residuals[t] = values[t]! - mean;
    } else {
        let st = 0;
        let sy = 0;
        let stt = 0;
        let sty = 0;
        for (let t = 0; t < n; t += 1) {
            st += t;
            sy += values[t]!;
            stt += t * t;
            sty += t * values[t]!;
        }
        const slope = (n * sty - st * sy) / (n * stt - st * st);
        const intercept = (sy - slope * st) / n;
        for (let t = 0; t < n; t += 1) residuals[t] = values[t]! - intercept - slope * t;
    }
    const partial: number[] = [];
    let acc = 0;
    for (const r of residuals) {
        acc += r;
        partial.push(acc);
    }
    let lrv = 0;
    for (let lag = 0; lag <= bandwidth; lag += 1) {
        let gamma = 0;
        for (let t = lag; t < n; t += 1) gamma += residuals[t]! * residuals[t - lag]!;
        gamma /= n;
        lrv += lag === 0 ? gamma : 2 * (1 - lag / (bandwidth + 1)) * gamma;
    }
    const squaredSum = partial.reduce((total, s) => total + s * s, 0);
    return {
        residuals,
        partial,
        lrv,
        squaredSum,
        statistic: squaredSum / (n * n * lrv),
        bandwidth,
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("KPSS Stationarity Test", () => {
    const defaults = mod.defaultInput as { values: number[]; mode: "level" | "trend" };
    const cases: Case[] = [
        { values: defaults.values, mode: "level" },
        {
            values: [0.5, -0.4, 0.2, 0.9, -0.3, 0.1, -0.6, 0.4, 0.0, 0.7, -0.2, 0.3],
            mode: "level",
            bandwidth: 2,
        },
        { values: [1, 2.4, 2.1, 3.6, 3.0, 4.4, 4.1, 5.2, 5.0, 6.1, 5.8], mode: "trend" },
        { values: [-2, -0.8, 0.1, 0.9, 2.2, 2.8, 4.1, 4.9, 6.2, 6.8], mode: "trend", bandwidth: 4 },
    ];

    it("reproduces residuals, long-run variance, and the LM statistic", () => {
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const ref = reference(testCase);
            const final = frames[frames.length - 1]!.meta;
            expect(Number(final["statistic"])).toBeCloseTo(ref.statistic, 10);
            expect(Number(final["lrv"])).toBeCloseTo(ref.lrv, 10);
            const partialFrame = frames.find((f) => Array.isArray(f.meta["partialSums"]));
            const reported = partialFrame!.meta["partialSums"] as number[];
            reported.forEach((value, t) => expect(value).toBeCloseTo(ref.partial[t]!, 10));
        }
    });

    it("rejects stationarity for a random walk and keeps it for noise", () => {
        const noise = [
            -0.16, -0.11, -0.45, 0.3, 0.27, 0.07, 0.25, -0.29, -0.17, 0.24, 0.09, -0.19, 0.24,
            -0.14, 0.03, -0.21, -0.17, 0.15, 0.28, 0.17, 0.1, -0.13, 0.05, -0.01, -0.14, 0.26,
            -0.11, 0.22, -0.05, -0.16,
        ];
        const walk = [
            0.25, 0.2, 0.39, 1.03, 1.35, 1.53, 2.05, 2.61, 2.34, 2.98, 2.84, 2.69, 3.33, 3.04, 3.07,
            2.75, 2.48, 2.8, 3.37, 3.83, 4.22, 3.94, 4.21, 4.35, 4.21, 4.75, 4.47, 4.92, 4.72, 4.39,
        ];
        const noiseFinal = [...mod.run({ values: noise, mode: "level" })].at(-1)!.meta;
        const walkFinal = [...mod.run({ values: walk, mode: "level" })].at(-1)!.meta;
        expect(Boolean(noiseFinal["reject"])).toBe(false);
        expect(Boolean(walkFinal["reject"])).toBe(true);
        expect(Number(walkFinal["statistic"])).toBeGreaterThan(Number(noiseFinal["statistic"]));
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
