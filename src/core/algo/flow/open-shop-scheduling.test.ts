/**
 * open-shop-scheduling.test.ts - Verifies the schedule against the
 * max(machine load, job load) lower bound and the requested processing times.
 */

import { describe, expect, it } from "vitest";
import openShop from "./open-shop-scheduling";

interface Task {
    machines: number;
    jobs: number;
    processing: number[][];
}

const collect = () => [...openShop.run(openShop.defaultInput)];

describe("OpenShopScheduling", () => {
    it("emits well-formed, sequential frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(openShop.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(openShop.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            for (const entity of frame.entities) {
                expect(entity.metadata.row).toBeGreaterThanOrEqual(0);
                expect(entity.metadata.col).toBeGreaterThanOrEqual(0);
            }
        });
    });

    it("schedules every unit exactly once without conflicts", () => {
        const task = openShop.defaultInput as Task;
        const slots = collect()
            .filter((frame) => Array.isArray(frame.meta.pairs))
            .map((frame) => frame.meta.pairs as unknown as number[][]);

        const counts = Array.from({ length: task.machines }, () =>
            Array<number>(task.jobs).fill(0),
        );
        for (const pairs of slots) {
            const usedMachines = new Set<number>();
            const usedJobs = new Set<number>();
            for (const pair of pairs) {
                const [machine, job] = pair;
                expect(machine).toBeGreaterThanOrEqual(0);
                expect(job).toBeGreaterThanOrEqual(0);
                expect(usedMachines.has(machine ?? -1)).toBe(false);
                expect(usedJobs.has(job ?? -1)).toBe(false);
                usedMachines.add(machine ?? -1);
                usedJobs.add(job ?? -1);
                const row = counts[machine ?? 0];
                if (row) {
                    row[job ?? 0] = (row[job ?? 0] ?? 0) + 1;
                }
            }
        }

        for (let m = 0; m < task.machines; m += 1) {
            for (let j = 0; j < task.jobs; j += 1) {
                expect(counts[m]?.[j]).toBe(task.processing[m]?.[j] ?? 0);
            }
        }
    });

    it("reaches the lower bound, so the makespan is optimal", () => {
        const task = openShop.defaultInput as Task;
        const rowLoads = task.processing.map((row) => row.reduce((a, b) => a + b, 0));
        const colLoads = Array.from({ length: task.jobs }, (_, j) =>
            task.processing.reduce((sum, row) => sum + (row[j] ?? 0), 0),
        );
        const lowerBound = Math.max(...rowLoads, ...colLoads);
        const frames = collect();
        const final = frames[frames.length - 1];
        expect(final?.meta.delta).toBe(lowerBound);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
