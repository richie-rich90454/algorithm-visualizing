/**
 * ewma-control-chart.test.ts - Independent recomputation of the EWMA series,
 * limits, and first signal, determinism, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ewma-control-chart";
import type { VisualFrame } from "@/types";

interface Params {
    data: number[];
    lambda: number;
    L: number;
    mu0: number;
    sigma: number;
}

function reference(params: Params) {
    const { data, lambda, L, mu0, sigma } = params;
    let z = mu0;
    const zSeries: number[] = [];
    const uclSeries: number[] = [];
    const lclSeries: number[] = [];
    let firstSignal = -1;
    for (let t = 1; t <= data.length; t += 1) {
        z = lambda * data[t - 1]! + (1 - lambda) * z;
        const sigmaZ = sigma * Math.sqrt((lambda / (2 - lambda)) * (1 - (1 - lambda) ** (2 * t)));
        const ucl = mu0 + L * sigmaZ;
        const lcl = mu0 - L * sigmaZ;
        zSeries.push(z);
        uclSeries.push(ucl);
        lclSeries.push(lcl);
        if (firstSignal < 0 && (z > ucl || z < lcl)) {
            firstSignal = t - 1;
            break;
        }
    }
    return { zSeries, uclSeries, lclSeries, firstSignal };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect(lines).toEqual(new Set(mod.pseudocode?.map((_, index) => index) ?? []));
}

describe("EWMA Control Chart", () => {
    it("recomputes the smoothed series, limits, and first signal", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta ?? {};
        const params: Params = {
            data: meta["data"] as number[],
            lambda: Number(meta["lambda"]),
            L: Number(meta["L"]),
            mu0: Number(meta["mu0"]),
            sigma: Number(meta["sigma"]),
        };
        const oracle = reference(params);
        expect(Number(meta["firstSignal"])).toBe(oracle.firstSignal);
        expect(oracle.firstSignal).toBeGreaterThanOrEqual(0);
        const zSeries = meta["zSeries"] as number[];
        const uclSeries = meta["uclSeries"] as number[];
        const lclSeries = meta["lclSeries"] as number[];
        expect(zSeries).toHaveLength(oracle.zSeries.length);
        for (let i = 0; i < zSeries.length; i += 1) {
            expect(zSeries[i]).toBeCloseTo(oracle.zSeries[i]!, 10);
            expect(uclSeries[i]).toBeCloseTo(oracle.uclSeries[i]!, 10);
            expect(lclSeries[i]).toBeCloseTo(oracle.lclSeries[i]!, 10);
        }
    });

    it("does not signal on an in-control series", () => {
        const meta = [...mod.run({ data: [10.1, 9.9, 10.0, 10.2, 9.8, 10.1], sigma: 1 })].at(-1)?.meta;
        expect(Number(meta?.["firstSignal"])).toBe(-1);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].at(-1)?.meta["zSeries"];
        const b = [...mod.run(mod.defaultInput)].at(-1)?.meta["zSeries"];
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
