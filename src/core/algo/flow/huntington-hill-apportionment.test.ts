/**
 * huntington-hill-apportionment.test.ts – Companion test for Huntington-Hill.
 */

import { describe, expect, it } from "vitest";
import mod from "./huntington-hill-apportionment";

interface ApportionmentInput {
    populations: number[];
    seats: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function priorityGreater(
    populationA: number,
    seatsA: number,
    populationB: number,
    seatsB: number,
): boolean {
    if (seatsA === 0 && seatsB === 0) return populationA > populationB;
    if (seatsA === 0) return true;
    if (seatsB === 0) return false;
    const left = populationA * populationA * (seatsB * (seatsB + 1));
    const right = populationB * populationB * (seatsA * (seatsA + 1));
    if (left !== right) return left > right;
    return populationA > populationB;
}

function oracle(populations: number[], seats: number): number[] {
    const allocation = populations.map(() => 0);
    for (let seat = 0; seat < seats; seat += 1) {
        let winner = 0;
        for (let index = 1; index < populations.length; index += 1) {
            if (
                priorityGreater(
                    populations[index] ?? 0,
                    allocation[index] ?? 0,
                    populations[winner] ?? 0,
                    allocation[winner] ?? 0,
                )
            ) {
                winner = index;
            }
        }
        allocation[winner] = (allocation[winner] ?? 0) + 1;
    }
    return allocation;
}

describe("Huntington-Hill Apportionment", () => {
    it("declares complete metadata and education", () => {
        expect(mod.id).toBe("huntington-hill-apportionment");
        expect(mod.category).toBe("flow");
        expect(mod.pseudocode?.length).toBeGreaterThanOrEqual(5);
        expect(mod.pseudocode?.length).toBeLessThanOrEqual(12);
        const education = mod.education;
        expect(education?.intuition.length).toBeGreaterThan(0);
        expect(education?.invariants.length).toBeGreaterThan(0);
        expect(education?.correctness.length).toBeGreaterThan(0);
        expect(education?.complexityRationale.length).toBeGreaterThan(0);
        expect(education?.uses.length).toBeGreaterThan(0);
        expect(education?.references.length).toBeGreaterThan(0);
        expect(education?.workedExample.length).toBeGreaterThan(0);
    });

    it("emits well-formed frames that terminate", () => {
        const input = mod.defaultInput as ApportionmentInput;
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.populations.length);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("matches an independent rational-priority oracle", () => {
        const input = mod.defaultInput as ApportionmentInput;
        const frames = collect(input);
        const last = frames[frames.length - 1];
        expect(last?.meta.finalAllocation).toBe(oracle(input.populations, input.seats).join(","));
    });

    it("matches the oracle for several seat counts", () => {
        const populations = [100, 80, 60, 40];
        for (const seats of [0, 3, 5, 12, 25]) {
            const frames = collect({ populations, seats });
            const last = frames[frames.length - 1];
            expect(last?.meta.finalAllocation).toBe(oracle(populations, seats).join(","));
            const allocation = String(last?.meta.finalAllocation ?? "")
                .split(",")
                .map(Number);
            expect(allocation.reduce((sum, value) => sum + value, 0)).toBe(seats);
        }
    });

    it("breaks first-seat ties by population", () => {
        const populations = [10, 100, 100];
        for (const seats of [1, 2, 4]) {
            const last = collect({ populations, seats }).at(-1);
            expect(last?.meta.finalAllocation).toBe(oracle(populations, seats).join(","));
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
    });
});
