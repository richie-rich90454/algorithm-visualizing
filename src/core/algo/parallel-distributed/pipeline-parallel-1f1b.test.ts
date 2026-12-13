/** pipeline-parallel-1f1b.test.ts - Dependency audit, closed-form GPipe makespan, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { simulatePipeline, type PipelineSchedule } from "./pipeline-parallel-1f1b";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length);
}

/** Audit every dependency and stage exclusion directly on the task list. */
function audit(schedule: PipelineSchedule): void {
    const { stages, microbatches, tasks } = schedule;
    expect(tasks.length).toBe(2 * stages * microbatches);
    const find = (kind: "F" | "B", mb: number, stage: number) =>
        tasks.find((task) => task.kind === kind && task.mb === mb && task.stage === stage)!;
    for (let mb = 0; mb < microbatches; mb += 1) {
        for (let stage = 0; stage < stages; stage += 1) {
            const forward = find("F", mb, stage);
            const backward = find("B", mb, stage);
            if (stage > 0)
                expect(forward.start).toBeGreaterThanOrEqual(find("F", mb, stage - 1).end);
            expect(backward.start).toBeGreaterThanOrEqual(forward.end);
            if (stage < stages - 1)
                expect(backward.start).toBeGreaterThanOrEqual(find("B", mb, stage + 1).end);
        }
    }
    for (let stage = 0; stage < stages; stage += 1) {
        const onStage = tasks
            .filter((task) => task.stage === stage)
            .sort((a, b) => a.start - b.start);
        for (let i = 1; i < onStage.length; i += 1) {
            expect(onStage[i]!.start).toBeGreaterThanOrEqual(onStage[i - 1]!.end);
        }
    }
    expect(schedule.bubble).toBe(schedule.makespan * stages - 2 * stages * microbatches);
}

describe("Pipeline parallelism", () => {
    it("honors every dependency in both schedules", () => {
        for (const [p, m] of [
            [4, 8],
            [2, 3],
            [1, 5],
            [5, 2],
        ] as const) {
            audit(simulatePipeline(p, m, "gpipe"));
            audit(simulatePipeline(p, m, "1f1b"));
        }
    });

    it("matches the closed-form GPipe makespan and never does worse with 1F1B", () => {
        for (const [p, m] of [
            [4, 8],
            [2, 3],
            [1, 5],
            [5, 2],
        ] as const) {
            const gpipe = simulatePipeline(p, m, "gpipe");
            const oneF1B = simulatePipeline(p, m, "1f1b");
            expect(gpipe.makespan).toBe(2 * m + 2 * p - 2);
            expect(oneF1B.makespan).toBeLessThanOrEqual(gpipe.makespan);
            expect(oneF1B.bubble).toBeLessThanOrEqual(gpipe.bubble);
            expect(oneF1B.utilization).toBeGreaterThanOrEqual(gpipe.utilization - 1e-12);
        }
    });

    it("is deterministic and emits well-formed frames covering every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]!.meta["done"]).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
