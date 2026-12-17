/**
 * timetable-scheduling.test.ts – Companion test for time-table propagation.
 *
 * The oracle enumerates every start combination inside the original windows
 * and records which start values occur in at least one capacity-feasible
 * schedule. A sound propagator must never exclude one of those values. The
 * test also checks that each frame's profile matches its compulsory cells.
 */

import { describe, expect, it } from "vitest";
import mod from "./timetable-scheduling";

interface Task {
    name: string;
    est: number;
    lst: number;
    p: number;
}

function readTasks(input: unknown): { capacity: number; tasks: Task[] } {
    const raw = input as {
        capacity: number;
        tasks: Array<{ name: string; release: number; latestStart: number; processing: number }>;
    };
    return {
        capacity: raw.capacity,
        tasks: raw.tasks.map((task) => ({
            name: task.name,
            est: task.release,
            lst: task.latestStart,
            p: task.processing,
        })),
    };
}

function bruteForce(capacity: number, tasks: Task[]) {
    const possible = tasks.map(() => new Set<number>());
    let any = false;
    const starts: number[] = [];

    const walk = (index: number): void => {
        if (index === tasks.length) {
            const load = new Map<number, number>();
            tasks.forEach((task, k) => {
                for (let t = starts[k] as number; t < (starts[k] as number) + task.p; t += 1) {
                    load.set(t, (load.get(t) ?? 0) + 1);
                }
            });
            if ([...load.values()].every((value) => value <= capacity)) {
                any = true;
                starts.forEach((start, k) => possible[k]?.add(start));
            }
            return;
        }
        const task = tasks[index] as Task;
        for (let start = task.est; start <= task.lst; start += 1) {
            starts.push(start);
            walk(index + 1);
            starts.pop();
        }
    };

    walk(0);
    return { any, possible };
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("TimetableScheduling", () => {
    const { capacity, tasks: original } = readTasks(mod.defaultInput);

    it("never removes a start used by a real schedule", () => {
        const { any, possible } = bruteForce(capacity, original);
        expect(any).toBe(true);

        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        const finalEst = String(last?.meta.est ?? "")
            .split(",")
            .map(Number);
        const finalLst = String(last?.meta.lst ?? "")
            .split(",")
            .map(Number);

        original.forEach((task, k) => {
            expect(finalEst[k]).toBeGreaterThanOrEqual(task.est);
            expect(finalLst[k]).toBeLessThanOrEqual(task.lst);
            expect(finalEst[k] as number).toBeLessThanOrEqual(finalLst[k] as number);
            for (const start of possible[k] ?? []) {
                expect(start).toBeGreaterThanOrEqual(finalEst[k] as number);
                expect(start).toBeLessThanOrEqual(finalLst[k] as number);
            }
        });
    });

    it("emits well-formed frames whose profiles match their compulsory cells", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toHaveLength(0);
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);

            const counted = new Map<number, number>();
            for (const entity of frame.entities) {
                if (entity.metadata.kind !== "task" || entity.metadata.compulsory !== true)
                    continue;
                const col = Number(entity.metadata.col);
                counted.set(col, (counted.get(col) ?? 0) + 1);
            }
            for (const entity of frame.entities) {
                if (entity.metadata.kind !== "profile") continue;
                const col = Number(entity.metadata.col);
                expect(Number(entity.metadata.load)).toBe(counted.get(col) ?? 0);
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates, is deterministic, and reports infeasibility soundly", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeLessThan(200);
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(JSON.stringify(frames));

        const tight = {
            capacity: 1,
            tasks: [
                { name: "A", release: 0, latestStart: 0, processing: 2 },
                { name: "B", release: 1, latestStart: 1, processing: 2 },
            ],
        };
        const tightFrames = collect(tight);
        expect(tightFrames.length).toBeLessThan(200);
        expect(tightFrames[tightFrames.length - 1]?.meta.feasible).toBe(false);
        const reference = bruteForce(1, [
            { name: "A", est: 0, lst: 0, p: 2 },
            { name: "B", est: 1, lst: 1, p: 2 },
        ]);
        expect(reference.any).toBe(false);
    });

    it("is sound on random small instances", () => {
        let seed = 0x2545f491;
        const random = (): number => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 0x100000000;
        };

        for (let trial = 0; trial < 25; trial += 1) {
            const capacity = 1 + Math.floor(random() * 3);
            const count = 2 + Math.floor(random() * 3);
            const tasks: Task[] = [];
            const payload: Array<{
                name: string;
                release: number;
                latestStart: number;
                processing: number;
            }> = [];
            for (let k = 0; k < count; k += 1) {
                const est = Math.floor(random() * 4);
                const p = 1 + Math.floor(random() * 2);
                const lst = est + Math.floor(random() * 3);
                tasks.push({ name: `T${k}`, est, lst, p });
                payload.push({ name: `T${k}`, release: est, latestStart: lst, processing: p });
            }

            const { any, possible } = bruteForce(capacity, tasks);
            const result = collect({ capacity, tasks: payload });
            const last = result[result.length - 1];
            const finalEst = String(last?.meta.est ?? "")
                .split(",")
                .map(Number);
            const finalLst = String(last?.meta.lst ?? "")
                .split(",")
                .map(Number);

            if (last?.meta.feasible === false) {
                expect(any).toBe(false);
            }
            tasks.forEach((task, k) => {
                expect(finalEst[k]).toBeGreaterThanOrEqual(task.est);
                expect(finalLst[k]).toBeLessThanOrEqual(task.lst);
                for (const start of possible[k] ?? []) {
                    expect(start).toBeGreaterThanOrEqual(finalEst[k] as number);
                    expect(start).toBeLessThanOrEqual(finalLst[k] as number);
                }
            });
        }
    });
});
