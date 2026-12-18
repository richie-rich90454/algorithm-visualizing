/**
 * morsel-driven-parallelism.test.ts - Independent greedy scheduler oracle,
 * schedule invariants, balanced and single-worker cases, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./morsel-driven-parallelism";

interface Input {
    morselCosts: number[];
    workers: number;
}

interface Assignment {
    morsel: number;
    worker: number;
    start: number;
    finish: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: the same greedy rule written as a plain loop. */
function oracle(input: Input): { schedule: Assignment[]; makespan: number; load: number[] } {
    const free = new Array<number>(input.workers).fill(0);
    const schedule: Assignment[] = [];
    input.morselCosts.forEach((cost, morsel) => {
        let chosen = 0;
        for (let worker = 1; worker < input.workers; worker += 1) {
            if ((free[worker] as number) < (free[chosen] as number)) chosen = worker;
        }
        const start = free[chosen] as number;
        free[chosen] = start + cost;
        schedule.push({ morsel, worker: chosen, start, finish: start + cost });
    });
    return { schedule, makespan: Math.max(...free), load: free };
}

function parseSchedule(last: VisualFrame): Assignment[] {
    return (last.meta["schedule"] as string[]).map((entry) => {
        const match = /^m(\d+):w(\d+):(\d+)-(\d+)$/.exec(entry);
        expect(match).not.toBeNull();
        return {
            morsel: Number(match![1]),
            worker: Number(match![2]),
            start: Number(match![3]),
            finish: Number(match![4]),
        };
    });
}

function checkFrames(frames: VisualFrame[]): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        const rows = frame.meta["rows"] as number;
        const cols = frame.meta["cols"] as number;
        expect(rows).toBeGreaterThanOrEqual(1);
        expect(cols).toBeGreaterThanOrEqual(1);
        expect(frame.entities).toHaveLength(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Morsel-Driven Parallelism", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent greedy scheduler", () => {
        const frames = collect();
        checkFrames(frames);
        const expected = oracle(input);
        const scheduled = parseSchedule(frames.at(-1)!);
        expect(scheduled).toEqual(expected.schedule);
        expect(frames.at(-1)!.meta["makespan"]).toBe(expected.makespan);
        expect(frames.at(-1)!.meta["workerFree"]).toEqual(expected.load);
    });

    it("assigns every morsel once with no overlap on a worker", () => {
        const scheduled = parseSchedule(collect().at(-1)!);
        expect(scheduled.map((assignment) => assignment.morsel).sort((a, b) => a - b)).toEqual(
            input.morselCosts.map((_, index) => index),
        );
        for (let worker = 0; worker < input.workers; worker += 1) {
            const row = scheduled
                .filter((assignment) => assignment.worker === worker)
                .sort((a, b) => a.start - b.start);
            for (let i = 1; i < row.length; i += 1) {
                expect(row[i]!.start).toBeGreaterThanOrEqual(row[i - 1]!.finish);
            }
            const load = row.reduce(
                (sum, assignment) => sum + (assignment.finish - assignment.start),
                0,
            );
            expect(load).toBe((collect().at(-1)!.meta["workerFree"] as number[])[worker]);
        }
    });

    it("balances perfectly when the costs divide evenly and cannot beat the ideal", () => {
        const balanced = collect({ morselCosts: [2, 2, 2, 2], workers: 2 }).at(-1)!;
        expect(balanced.meta["makespan"]).toBe(4);
        expect(balanced.meta["efficiency"]).toBe(1);

        const skewed = collect({ morselCosts: [5, 1, 1], workers: 2 }).at(-1)!;
        const total = 7;
        expect(skewed.meta["makespan"] as number).toBeGreaterThanOrEqual(Math.ceil(total / 2));

        const single = collect({ morselCosts: [3, 4, 2], workers: 1 }).at(-1)!;
        expect(single.meta["makespan"]).toBe(9);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect());
        expect([...lines].sort((a, b) => a - b)).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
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
