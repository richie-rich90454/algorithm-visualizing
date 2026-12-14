/**
 * job-shop-scheduling.test.ts - Independent exhaustive oracle, schedule
 * validity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./job-shop-scheduling";

type Operation = [number, number];
type Job = Operation[];

/** Exhaustive search over every job-respecting operation order. */
function oracle(jobs: Job[]): number {
    const machineCount = jobs.reduce((m, job) => Math.max(m, ...job.map(([machine]) => machine + 1)), 0);
    const next = jobs.map(() => 0);
    const jobReady = jobs.map(() => 0);
    const machineReady = new Array<number>(machineCount).fill(0);
    const total = jobs.reduce((n, job) => n + job.length, 0);
    let best = Infinity;

    const recurse = (placed: number): void => {
        if (placed === total) {
            best = Math.min(best, Math.max(...machineReady, ...jobReady));
            return;
        }
        for (let job = 0; job < jobs.length; job += 1) {
            const op = next[job] ?? 0;
            const entry = jobs[job]?.[op];
            if (!entry) {
                continue;
            }
            const [machine, duration] = entry;
            const start = Math.max(jobReady[job] ?? 0, machineReady[machine] ?? 0);
            const oldJob = jobReady[job] ?? 0;
            const oldMachine = machineReady[machine] ?? 0;
            jobReady[job] = start + duration;
            machineReady[machine] = start + duration;
            next[job] = op + 1;
            recurse(placed + 1);
            next[job] = op;
            jobReady[job] = oldJob;
            machineReady[machine] = oldMachine;
        }
    };

    recurse(0);
    return best;
}

describe("Job Shop Scheduling", () => {
    const input = mod.defaultInput as { jobs: Job[] };

    it("finds the exhaustive optimum", () => {
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        expect(last.meta["best"] as number).toBe(oracle(input.jobs));
    });

    it("returns a feasible non-overlapping schedule", () => {
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        const ops = last.entities.map((entity) => ({
            job: Number(entity.metadata["job"]),
            machine: Number(entity.metadata["row"]),
            start: Number(entity.metadata["col"]),
            duration: Number(entity.metadata["duration"]),
            id: entity.id,
        }));
        expect(ops).toHaveLength(input.jobs.reduce((n, job) => n + job.length, 0));
        expect(new Set(ops.map((op) => op.id)).size).toBe(ops.length);

        for (const key of ["job", "machine"] as const) {
            const groups = new Map<number, typeof ops>();
            for (const op of ops) {
                const list = groups.get(op[key]) ?? [];
                list.push(op);
                groups.set(op[key], list);
            }
            for (const list of groups.values()) {
                const sorted = [...list].sort((a, b) => a.start - b.start);
                for (let i = 1; i < sorted.length; i += 1) {
                    expect(sorted[i]!.start).toBeGreaterThanOrEqual(
                        sorted[i - 1]!.start + sorted[i - 1]!.duration,
                    );
                }
            }
        }

        // Operations of one job must appear in their given order.
        for (let job = 0; job < input.jobs.length; job += 1) {
            const order = ops
                .filter((op) => op.job === job)
                .map((op) => Number(op.id.split("-")[2]))
                .sort((a, b) => a - b);
            expect(order).toEqual(input.jobs[job]!.map((_, index) => index));
        }

        const makespan = Math.max(...ops.map((op) => op.start + op.duration));
        expect(makespan).toBe(last.meta["best"] as number);
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            expect(Array.isArray(frame.entities)).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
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
