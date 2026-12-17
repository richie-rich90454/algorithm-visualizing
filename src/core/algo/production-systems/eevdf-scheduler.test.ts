/**
 * eevdf-scheduler.test.ts - Independent lag-based scheduler, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { simulateEevdf, type EevdfTask } from "./eevdf-scheduler";
import type { VisualFrame } from "@/types";

/** Independent EEVDF transcribed with virtual service and lag. */
function reference(tasks: EevdfTask[], slice: number): { order: string[]; service: number[] } {
    const weights = tasks.map((task) => task.weight);
    const left = tasks.map((task) => task.burst);
    const service = tasks.map(() => 0);
    const order: string[] = [];
    while (left.some((amount) => amount > 0)) {
        const runnable = left
            .map((amount, index) => (amount > 0 ? index : -1))
            .filter((index) => index >= 0);
        const totalWeight = runnable.reduce((sum, index) => sum + weights[index]!, 0);
        const systemVirtual =
            runnable.reduce((sum, index) => sum + service[index]!, 0) / totalWeight;
        const virtual = service.map((amount, index) => amount / weights[index]!);
        const candidates = runnable
            .filter((index) => virtual[index]! - systemVirtual <= 0)
            .map((index) => ({ index, deadline: virtual[index]! + slice / weights[index]! }))
            .sort((a, b) => a.deadline - b.deadline || a.index - b.index);
        const pool =
            candidates.length > 0
                ? candidates
                : runnable
                      .map((index) => ({
                          index,
                          deadline: virtual[index]! + slice / weights[index]!,
                      }))
                      .sort((a, b) => a.deadline - b.deadline || a.index - b.index);
        const chosen = pool[0]!.index;
        const run = Math.min(slice, left[chosen]!);
        left[chosen] = left[chosen]! - run;
        service[chosen] = service[chosen]! + run;
        order.push(tasks[chosen]!.id);
    }
    return { order, service };
}

function checkFrames(frames: VisualFrame[], taskCount: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(taskCount);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("EEVDF Scheduler", () => {
    it("matches an independent lag-based simulation", () => {
        const cases: Array<{ tasks: EevdfTask[]; slice: number }> = [
            {
                tasks: [
                    { id: "A", weight: 1, burst: 4 },
                    { id: "B", weight: 2, burst: 4 },
                    { id: "C", weight: 1, burst: 2 },
                ],
                slice: 2,
            },
            {
                tasks: [
                    { id: "X", weight: 3, burst: 9 },
                    { id: "Y", weight: 1, burst: 3 },
                ],
                slice: 1,
            },
            {
                tasks: [
                    { id: "P", weight: 1, burst: 1 },
                    { id: "Q", weight: 1, burst: 1 },
                    { id: "R", weight: 1, burst: 1 },
                ],
                slice: 2,
            },
            {
                tasks: [
                    { id: "S", weight: 5, burst: 10 },
                    { id: "T", weight: 2, burst: 4 },
                    { id: "U", weight: 1, burst: 1 },
                ],
                slice: 3,
            },
        ];
        for (const testCase of cases) {
            const result = simulateEevdf(testCase.tasks, testCase.slice);
            const expected = reference(testCase.tasks, testCase.slice);
            expect(result.order).toEqual(expected.order);
            expect(result.served).toEqual(expected.service);
        }
    });

    it("finishes every burst and honors the slice", () => {
        const tasks: EevdfTask[] = [
            { id: "A", weight: 1, burst: 5 },
            { id: "B", weight: 3, burst: 5 },
        ];
        const result = simulateEevdf(tasks, 2);
        expect(result.served).toEqual([5, 5]);
        expect(result.steps.every((step) => step.run > 0 && step.run <= 2)).toBe(true);
        expect(result.steps.reduce((sum, step) => sum + step.run, 0)).toBe(10);
    });

    it("emits well-formed, deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, 3);
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        const final = first[first.length - 1]?.meta;
        expect(final?.["served"]).toEqual([4, 4, 2]);
        const defaults = mod.defaultInput as { tasks: EevdfTask[]; slice: number };
        expect(final?.["order"]).toEqual(simulateEevdf(defaults.tasks, defaults.slice).order);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
