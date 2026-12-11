/** aalen-johansen.test.ts - Independent incidence oracle, partition property, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./aalen-johansen";
import type { VisualFrame } from "@/types";

function reference(times: number[], types: number[]): { survival: number; cif1: number; cif2: number } {
    const observations = times
        .map((time, index) => ({ time, type: Math.max(0, Math.floor(types[index] ?? 0)) }))
        .sort((a, b) => (a.time !== b.time ? a.time - b.time : a.type - b.type));
    const eventTimes = [...new Set(observations.filter((observation) => observation.type > 0).map((observation) => observation.time))].sort(
        (a, b) => a - b,
    );
    let survival = 1;
    let cif1 = 0;
    let cif2 = 0;
    for (const time of eventTimes) {
        const atRisk = observations.filter((observation) => observation.time >= time).length;
        const d1 = observations.filter((observation) => observation.time === time && observation.type === 1).length;
        const d2 = observations.filter((observation) => observation.time === time && observation.type === 2).length;
        cif1 += survival * (d1 / atRisk);
        cif2 += survival * (d2 / atRisk);
        survival *= 1 - (d1 + d2) / atRisk;
    }
    return { survival, cif1, cif2 };
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBe(rows * 6 + 2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * 7);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Aalen-Johansen Estimator", () => {
    const times = [2, 3, 3, 4, 5, 5, 6, 7, 7, 8, 9, 10];
    const types = [1, 2, 0, 1, 2, 2, 1, 0, 1, 2, 1, 0];

    it("matches an independent cumulative-incidence computation", () => {
        const frames = [...mod.run({ times, types })];
        checkFrames(frames, 8);
        const meta = frames[frames.length - 1]!.meta;
        const expected = reference(times, types);
        expect(Number(meta["survival"])).toBeCloseTo(expected.survival, 10);
        expect(Number(meta["cif1"])).toBeCloseTo(expected.cif1, 10);
        expect(Number(meta["cif2"])).toBeCloseTo(expected.cif2, 10);
    });

    it("partitions probability into both incidences plus survival", () => {
        for (const input of [
            { times, types },
            { times: [1, 2, 2, 3, 5], types: [1, 1, 2, 0, 2] },
            { times: [4, 4, 4], types: [1, 2, 0] },
        ]) {
            const frames = [...mod.run(input)];
            const meta = frames[frames.length - 1]!.meta;
            const total = Number(meta["survival"]) + Number(meta["cif1"]) + Number(meta["cif2"]);
            expect(total).toBeCloseTo(1, 10);
        }
    });

    it("reduces to one minus Kaplan-Meier with a single cause", () => {
        const singleTimes = [2, 4, 4, 5, 7, 9];
        const singleTypes = [1, 0, 1, 1, 0, 1];
        const frames = [...mod.run({ times: singleTimes, types: singleTypes })];
        const meta = frames[frames.length - 1]!.meta;
        let survival = 1;
        const eventTimes = [...new Set(singleTimes.filter((_time, index) => singleTypes[index] === 1))].sort((a, b) => a - b);
        for (const time of eventTimes) {
            const atRisk = singleTimes.filter((t) => t >= time).length;
            const events = singleTimes.filter((t, index) => t === time && singleTypes[index] === 1).length;
            survival *= 1 - events / atRisk;
        }
        expect(Number(meta["cif1"])).toBeCloseTo(1 - survival, 10);
        expect(Number(meta["cif2"])).toBe(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(50);
        expect(generator.next().done).toBe(true);
    });
});
