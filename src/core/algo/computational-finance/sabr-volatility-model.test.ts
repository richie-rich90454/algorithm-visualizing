/**
 * sabr-volatility-model.test.ts - Independent at-the-money expansion, rho = 0
 * strike symmetry, flat-vol degeneracy, continuity at z = 0, positivity, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sabr-volatility-model";

interface Input {
    forward: number;
    strikes: number[];
    alpha: number;
    beta: number;
    rho: number;
    nu: number;
    maturity: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], bars: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(bars);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) {
            expect(Number.isFinite(entity.value)).toBe(true);
        }
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

/** Independent closed form for the at-the-money expansion, K = F. */
function atmOracle(input: Input): number {
    const { forward: f, alpha, beta, rho, nu, maturity } = input;
    const oneMinusBeta = 1 - beta;
    const leading = alpha / f ** oneMinusBeta;
    const correction =
        1 +
        maturity *
            ((oneMinusBeta ** 2 * alpha ** 2) / (24 * f ** (2 * oneMinusBeta)) +
                (rho * beta * nu * alpha) / (4 * f ** oneMinusBeta) +
                ((2 - 3 * rho ** 2) / 24) * nu ** 2);
    return leading * correction;
}

describe("SABR Implied Volatility", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent at-the-money expansion", () => {
        const frames = collect(input);
        checkFrames(frames, input.strikes.length);
        const last = frames.at(-1)!;
        expect(last.meta["atmVolatility"]).toBeCloseTo(atmOracle(input), 7);
    });

    it("is symmetric around the forward when rho = 0 and beta = 1", () => {
        const symmetric = { ...input, beta: 1, rho: 0, strikes: [80, 90, 100, 10000 / 90, 10000 / 80] };
        const vols = collect(symmetric).at(-1)!.meta["vols"] as number[];
        expect(vols[0]).toBeCloseTo(vols[4] as number, 10);
        expect(vols[1]).toBeCloseTo(vols[3] as number, 10);
        expect(vols[2]).toBeCloseTo(atmOracle(symmetric), 7);
    });

    it("collapses to the constant alpha when beta = 1 and nu = 0", () => {
        const flat = { ...input, beta: 1, nu: 0 };
        const vols = collect(flat).at(-1)!.meta["vols"] as number[];
        for (const vol of vols) expect(vol).toBeCloseTo(flat.alpha, 12);
    });

    it("stays continuous as the strike approaches the forward", () => {
        const near = { ...input, strikes: [input.forward * (1 - 1e-6), input.forward, input.forward * (1 + 1e-6)] };
        const vols = collect(near).at(-1)!.meta["vols"] as number[];
        const center = vols[1] as number;
        expect(vols[0]).toBeCloseTo(center, 6);
        expect(vols[2]).toBeCloseTo(center, 6);
    });

    it("stays finite and non-negative across a range of parameters", () => {
        for (const params of [
            { ...input, beta: 0, rho: 0.5, nu: 0.1 },
            { ...input, beta: 1, rho: -0.9, nu: 2 },
            { ...input, rho: 0.99, nu: 5, maturity: 30 },
        ]) {
            for (const vol of collect(params).at(-1)!.meta["vols"] as number[]) {
                expect(Number.isFinite(vol)).toBe(true);
                expect(vol).toBeGreaterThanOrEqual(0);
            }
        }
        for (const vol of collect(input).at(-1)!.meta["vols"] as number[]) {
            expect(vol).toBeGreaterThan(0);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
