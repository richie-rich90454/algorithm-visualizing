/**
 * multiprocessor-scheduling-dp.test.ts – Exhaustive assignment oracle, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./multiprocessor-scheduling-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Minimum makespan by trying every job-to-machine assignment. */
function bruteForce(jobs: number[], machines: number): number {
    const loads = new Array<number>(machines).fill(0);
    let best = Number.POSITIVE_INFINITY;
    const recurse = (index: number): void => {
        if (index === jobs.length) {
            best = Math.min(best, Math.max(...loads));
            return;
        }
        for (let machine = 0; machine < machines; machine += 1) {
            loads[machine] = (loads[machine] ?? 0) + (jobs[index] ?? 0);
            recurse(index + 1);
            loads[machine] = (loads[machine] ?? 0) - (jobs[index] ?? 0);
        }
    };
    recurse(0);
    return best;
}

function reported(frames: VisualFrame[]): number {
    const last = frames[frames.length - 1];
    return Number(last?.meta["makespan"] ?? -1);
}

describe("Multiprocessor Scheduling (DP)", () => {
    it("matches the exhaustive assignment oracle", () => {
        const cases: Array<{ jobs: number[]; machines: number }> = [
            { jobs: [3, 2, 2, 1, 1], machines: 3 },
            { jobs: [5, 5, 4, 4, 3], machines: 2 },
            { jobs: [1, 2, 3], machines: 2 },
            { jobs: [8, 7, 6, 5, 4, 3], machines: 3 },
        ];
        for (const { jobs, machines } of cases) {
            const frames = collect({ jobs, machines });
            expect(reported(frames)).toBe(bruteForce(jobs, machines));
        }
    });

    it("replays an assignment whose loads attain the optimum", () => {
        const jobs = [3, 2, 2, 1, 1];
        const machines = 3;
        const frames = collect({ jobs, machines });
        const last = frames[frames.length - 1];
        const loads = last?.meta["loads"] as number[];
        expect(Math.max(...loads)).toBe(reported(frames));
        expect(loads.reduce((sum, value) => sum + value, 0)).toBe(
            jobs.reduce((sum, value) => sum + value, 0),
        );
    });

    it("emits well-formed array frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
