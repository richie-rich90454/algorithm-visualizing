/**
 * fama-french-three-factor.test.ts - Exact recovery on synthetic data,
 * independent normal-equation and R^2 checks, rank deficiency, frame shape,
 * line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./fama-french-three-factor";

interface Observation {
    mkt: number;
    smb: number;
    hml: number;
    r: number;
}

const input = mod.defaultInput as { observations: Observation[] };

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function row(observation: Observation): number[] {
    return [1, observation.mkt, observation.smb, observation.hml];
}

function checkFrames(frames: VisualFrame[]): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(4);
        expect(frame.meta["cols"]).toBe(5);
        expect(frame.entities).toHaveLength(20);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Fama-French Three-Factor Model", () => {
    it("recovers known coefficients exactly from noiseless data", () => {
        const truth = [0.02, 1.1, -0.4, 0.7];
        const factors: Array<[number, number, number]> = [
            [0.01, 0.0, 0.0],
            [0.0, 0.02, 0.0],
            [0.0, 0.0, 0.03],
            [-0.02, 0.01, 0.01],
            [0.03, -0.01, 0.02],
            [0.01, 0.02, -0.01],
            [-0.01, -0.02, 0.01],
            [0.02, 0.01, 0.02],
        ];
        const observations = factors.map(([mkt, smb, hml]) => ({
            mkt,
            smb,
            hml,
            r: truth[0]! + truth[1]! * mkt + truth[2]! * smb + truth[3]! * hml,
        }));
        const last = collect({ observations }).at(-1)!;
        const beta = last.meta["beta"] as number[];
        beta.forEach((value, index) => expect(value).toBeCloseTo(truth[index]!, 6));
        expect(last.meta["r2"]).toBeCloseTo(1, 9);
    });

    it("satisfies the normal equations and recomputes R^2 independently", () => {
        const observations = input.observations;
        const frames = collect();
        const last = frames.at(-1)!;
        const beta = last.meta["beta"] as number[];

        const xtx = Array.from({ length: 4 }, () => new Array<number>(4).fill(0));
        const xty = new Array<number>(4).fill(0);
        for (const observation of observations) {
            const x = row(observation);
            for (let i = 0; i < 4; i += 1) {
                for (let j = 0; j < 4; j += 1) xtx[i]![j]! += x[i]! * x[j]!;
                xty[i]! += x[i]! * observation.r;
            }
        }
        expect(last.meta["xtx"]).toEqual(xtx);
        expect(last.meta["xty"]).toEqual(xty);

        for (let j = 0; j < 4; j += 1) {
            const gradient = observations.reduce(
                (sum, observation) => {
                    const x = row(observation);
                    const prediction = x.reduce((dot, value, index) => dot + value * beta[index]!, 0);
                    return sum + x[j]! * (prediction - observation.r);
                },
                0,
            );
            expect(Math.abs(gradient)).toBeLessThan(1e-7);
        }

        const mean = observations.reduce((sum, observation) => sum + observation.r, 0) / observations.length;
        const sse = observations.reduce((sum, observation) => {
            const prediction = row(observation).reduce((dot, value, index) => dot + value * beta[index]!, 0);
            return sum + (observation.r - prediction) ** 2;
        }, 0);
        const sst = observations.reduce((sum, observation) => sum + (observation.r - mean) ** 2, 0);
        expect(last.meta["r2"]).toBeCloseTo(1 - sse / sst, 6);
        expect(last.meta["sse"]).toBeCloseTo(sse, 9);
        expect(last.meta["sst"]).toBeCloseTo(sst, 9);
    });

    it("stays finite on a rank-deficient system", () => {
        const observations = [
            { mkt: 0.01, smb: 0.01, hml: 0.01, r: 0.02 },
            { mkt: 0.01, smb: 0.01, hml: 0.01, r: 0.02 },
        ];
        const last = collect({ observations }).at(-1)!;
        const beta = last.meta["beta"] as number[];
        expect(beta.every((value) => Number.isFinite(value))).toBe(true);
        expect(Number.isFinite(last.meta["r2"] as number)).toBe(true);
        expect(last.meta["singular"]).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect());
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
