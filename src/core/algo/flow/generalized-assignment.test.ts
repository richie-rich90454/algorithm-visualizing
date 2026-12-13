import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./generalized-assignment";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
        usedLines.add(frame.codeLineNumber!);
    });
    expect(usedLines.size).toBe(module.pseudocode!.length);
}

/** Independent oracle: try every one of the m^n assignments. */
function bruteForce(
    costs: number[][],
    sizes: number[][],
    capacities: number[],
): { cost: number; assignment: number[] | null } {
    const machines = capacities.length;
    const jobs = costs[0]!.length;
    let best = Infinity;
    let bestAssignment: number[] | null = null;
    for (let code = 0; code < machines ** jobs; code += 1) {
        let rest = code;
        const used = new Array(machines).fill(0);
        const assignment: number[] = [];
        let cost = 0;
        for (let job = 0; job < jobs; job += 1) {
            const machine = rest % machines;
            rest = Math.floor(rest / machines);
            assignment.push(machine);
            used[machine] += sizes[machine]![job]!;
            cost += costs[machine]![job]!;
        }
        if (used.some((load, machine) => load > capacities[machine]!)) continue;
        if (cost < best) {
            best = cost;
            bestAssignment = assignment;
        }
    }
    return { cost: best, assignment: bestAssignment };
}

describe("Generalized Assignment", () => {
    it("terminates with well-formed frames", () => {
        checkFrames([...module.run(module.defaultInput)]);
    });

    it("finds the exact optimum of the default instance", () => {
        const costs = [
            [4, 6, 3, 5],
            [6, 4, 5, 3],
        ];
        const sizes = [
            [2, 3, 1, 2],
            [3, 1, 2, 3],
        ];
        const capacities = [6, 6];
        const frames = [...module.run({ costs, sizes, capacities })];
        checkFrames(frames);
        const expected = bruteForce(costs, sizes, capacities);
        const last = frames[frames.length - 1]!;
        expect(last.meta.best).toBe(expected.cost);
        expect(expected.cost).toBe(14);
        const assignment = last.meta.bestAssignment as number[];
        const load = [0, 0];
        let cost = 0;
        assignment.forEach((machine, job) => {
            load[machine]! += sizes[machine]![job]!;
            cost += costs[machine]![job]!;
        });
        expect(cost).toBe(expected.cost);
        expect(load[0]).toBeLessThanOrEqual(capacities[0]!);
        expect(load[1]).toBeLessThanOrEqual(capacities[1]!);
    });

    it("reports infeasibility when capacities are too small", () => {
        const frames = [
            ...module.run({
                costs: [
                    [1, 1, 1],
                    [1, 1, 1],
                ],
                sizes: [
                    [3, 3, 3],
                    [3, 3, 3],
                ],
                capacities: [4, 4],
            }),
        ];
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        });
        const last = frames[frames.length - 1]!;
        expect(last.meta.optimal).toBe(false);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...module.run(module.defaultInput)]);
        const second = JSON.stringify([...module.run(module.defaultInput)]);
        expect(first).toBe(second);
    });
});
