/**
 * unrelated-machines-scheduling-dp.test.ts - Compares the DP optimum with
 * exhaustive assignment enumeration.
 */

import { describe, expect, it } from "vitest";
import mod from "./unrelated-machines-scheduling-dp";

function bruteMakespan(jobs: Array<[number, number]>): number {
    if (jobs.length === 0) return 0;
    let best = Infinity;
    for (let mask = 0; mask < 1 << jobs.length; mask += 1) {
        let load1 = 0;
        let load2 = 0;
        for (let index = 0; index < jobs.length; index += 1) {
            const job = jobs[index] as [number, number];
            if ((mask & (1 << index)) !== 0) load1 += job[0];
            else load2 += job[1];
        }
        best = Math.min(best, Math.max(load1, load2));
    }
    return best;
}

describe("Unrelated Machines Scheduling (2 Machines, DP)", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(8);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("matches exhaustive enumeration on the default jobs", () => {
        const task = mod.defaultInput as { jobs: Array<[number, number]> };
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        expect(Number(last?.meta.makespan)).toBe(bruteMakespan(task.jobs));

        const assignment = String(last?.meta.assignment)
            .split(",")
            .filter((entry) => entry.length > 0)
            .map(Number);
        expect(assignment.length).toBe(task.jobs.length);
        let load1 = 0;
        let load2 = 0;
        assignment.forEach((machine, index) => {
            const job = task.jobs[index] as [number, number];
            if (machine === 0) load1 += job[0];
            else load2 += job[1];
        });
        expect(Math.max(load1, load2)).toBe(Number(last?.meta.makespan));
    });

    it("matches exhaustive enumeration on random jobs", () => {
        let state = 24680;
        const random = (): number => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0x100000000;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const count = 1 + Math.floor(random() * 7);
            const jobs: Array<[number, number]> = Array.from({ length: count }, () => [
                Math.floor(random() * 9),
                Math.floor(random() * 9),
            ]);
            const frames = [...mod.run({ jobs })];
            expect(Number(frames[frames.length - 1]?.meta.makespan), `trial ${trial}`).toBe(
                bruteMakespan(jobs),
            );
        }
    });

    it("handles a single job and an empty list", () => {
        expect(Number([...mod.run({ jobs: [[7, 2]] })].pop()?.meta.makespan)).toBe(2);
        expect(Number([...mod.run({ jobs: [] })].pop()?.meta.makespan)).toBe(0);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
