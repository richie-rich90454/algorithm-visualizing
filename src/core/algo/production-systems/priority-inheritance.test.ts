/** priority-inheritance.test.ts - Inversion avoided, invariants, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { simulatePriorityInheritance, type TaskSpec } from "./priority-inheritance";
import type { VisualFrame } from "@/types";

const tasks: TaskSpec[] = [
    { name: "L", base: 1, burst: 3, arrival: 0, needsLock: true },
    { name: "H", base: 10, burst: 1, arrival: 1, needsLock: true },
    { name: "M", base: 5, burst: 2, arrival: 2, needsLock: false },
];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(tasks.length * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("priority-inheritance");
    });
}

describe("Priority inheritance mutex", () => {
    it("lets the high-priority task finish before the medium one", () => {
        const withInheritance = simulatePriorityInheritance(tasks, true);
        const withoutInheritance = simulatePriorityInheritance(tasks, false);
        expect(withInheritance.completion["H"]).toBeLessThan(
            withInheritance.completion["M"] ?? Infinity,
        );
        expect(withoutInheritance.completion["M"]).toBeLessThan(
            withoutInheritance.completion["H"] ?? Infinity,
        );
        expect(withInheritance.order).toEqual(["L", "H", "M"]);
        expect(withoutInheritance.order).toEqual(["M", "L", "H"]);
    });

    it("conserves work and never undercuts a blocked waiter", () => {
        const result = simulatePriorityInheritance(tasks, true);
        for (const task of tasks) {
            const ran = result.ticks.filter((tick) => tick.chosen === task.name).length;
            expect(ran).toBe(task.burst);
        }
        expect(result.ticks).toHaveLength(tasks.reduce((sum, task) => sum + task.burst, 0));
        for (const tick of result.ticks) {
            if (tick.owner === null) continue;
            const effective = tick.effective[tick.owner] ?? 0;
            for (const waiter of tick.blocked) {
                const base = tasks.find((task) => task.name === waiter)?.base ?? 0;
                expect(effective).toBeGreaterThanOrEqual(base);
            }
        }
        expect(simulatePriorityInheritance(tasks, true)).toEqual(result);
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["orderWith"]).toEqual(["L", "H", "M"]);
        expect(final?.["orderWithout"]).toEqual(["M", "L", "H"]);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
