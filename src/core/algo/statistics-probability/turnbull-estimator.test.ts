/**
 * turnbull-estimator.test.ts - Independent EM oracle, fixed point, frames, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./turnbull-estimator";
import type { VisualFrame } from "@/types";

interface Observation {
    left: number;
    right: number;
    count: number;
}

function endpointRanges(observations: Observation[]): { endpoints: number[]; ranges: number[][] } {
    const endpoints = [...new Set(observations.flatMap((o) => [o.left, o.right]))].sort((a, b) => a - b);
    const intervals = endpoints.length - 1;
    const ranges = observations.map((observation) => {
        const inside: number[] = [];
        for (let index = 0; index < intervals; index += 1) {
            if ((endpoints[index] ?? 0) >= observation.left && (endpoints[index + 1] ?? 0) <= observation.right) {
                inside.push(index);
            }
        }
        return inside.length > 0 ? inside : [0];
    });
    return { endpoints, ranges };
}

/** Independently written EM for the grouped multinomial likelihood. */
function referenceMasses(observations: Observation[]): number[] {
    const { endpoints, ranges } = endpointRanges(observations);
    const intervals = endpoints.length - 1;
    let masses = new Array<number>(intervals).fill(1 / intervals);
    for (let iteration = 0; iteration < 200; iteration += 1) {
        const expected = new Array<number>(intervals).fill(0);
        observations.forEach((observation, index) => {
            const inside = ranges[index] ?? [];
            const total = inside.reduce((sum, position) => sum + (masses[position] ?? 0), 0);
            for (const position of inside) {
                expected[position] =
                    (expected[position] ?? 0) + (observation.count * (masses[position] ?? 0)) / total;
            }
        });
        const total = expected.reduce((sum, value) => sum + value, 0);
        const next = expected.map((value) => value / total);
        const change = Math.max(...next.map((value, index) => Math.abs(value - (masses[index] ?? 0))));
        masses = next;
        if (change < 1e-12) {
            break;
        }
    }
    return masses;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const masses = frame.meta["masses"] as number[];
        expect(masses.every((mass) => mass >= 0)).toBe(true);
    });
}

describe("Turnbull Estimator", () => {
    it("converges to the same NPMLE as an independent EM implementation", () => {
        const input = mod.defaultInput as { observations: Observation[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finalMasses = frames[frames.length - 1]?.meta["masses"] as number[];
        expect(finalMasses.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 10);
        const expected = referenceMasses(input.observations);
        finalMasses.forEach((mass, index) => {
            expect(mass).toBeCloseTo(expected[index] ?? 0, 6);
        });
    });

    it("satisfies the self-consistency fixed point", () => {
        const input = mod.defaultInput as { observations: Observation[] };
        const frames = [...mod.run(input)];
        const masses = frames[frames.length - 1]?.meta["masses"] as number[];
        const { ranges } = endpointRanges(input.observations);
        const total = input.observations.reduce((sum, observation) => sum + observation.count, 0);
        masses.forEach((mass, position) => {
            let expected = 0;
            input.observations.forEach((observation, index) => {
                const inside = ranges[index] ?? [];
                if (!inside.includes(position)) {
                    return;
                }
                const probability = inside.reduce((sum, spot) => sum + (masses[spot] ?? 0), 0);
                expected += (observation.count * mass) / probability;
            });
            expect(expected / total).toBeCloseTo(mass, 6);
        });
    });

    it("never decreases the log-likelihood", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const logged = frames.filter((frame) => frame.codeLineNumber === 5);
        expect(logged.length).toBeGreaterThan(1);
        for (let index = 1; index < logged.length; index += 1) {
            expect(Number(logged[index]?.meta["logLikelihood"])).toBeGreaterThanOrEqual(
                Number(logged[index - 1]?.meta["logLikelihood"]) - 1e-9,
            );
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
