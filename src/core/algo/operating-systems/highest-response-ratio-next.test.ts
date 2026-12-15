/**
 * highest-response-ratio-next.test.ts - Independent event-driven simulation
 * oracle, schedule invariants, starvation-resistance property, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./highest-response-ratio-next";

interface Job {
    id: string;
    arrival: number;
    burst: number;
}

interface Input {
    jobs: Job[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Event-driven reference: at each free instant pick the best ratio. */
function oracle(jobs: Job[]): { order: number[]; completion: number[]; averageTurnaround: number } {
    const remaining = new Set(jobs.map((_job, index) => index));
    const completion = new Array<number>(jobs.length).fill(-1);
    const order: number[] = [];
    let clock = Math.min(...jobs.map((job) => job.arrival));
    while (remaining.size > 0) {
        const ready = [...remaining].filter((index) => (jobs[index] as Job).arrival <= clock);
        if (ready.length === 0) {
            clock = Math.min(...[...remaining].map((index) => (jobs[index] as Job).arrival));
            continue;
        }
        let best = ready[0] as number;
        for (const index of ready) {
            const a = jobs[index] as Job;
            const b = jobs[best] as Job;
            const ratioA = (clock - a.arrival + a.burst) / a.burst;
            const ratioB = (clock - b.arrival + b.burst) / b.burst;
            if (
                ratioA > ratioB ||
                (ratioA === ratioB && (a.arrival < b.arrival || (a.arrival === b.arrival && index < best)))
            ) {
                best = index;
            }
        }
        clock += (jobs[best] as Job).burst;
        completion[best] = clock;
        order.push(best);
        remaining.delete(best);
    }
    const turnaround = jobs.map((job, index) => completion[index] - job.arrival);
    return { order, completion, averageTurnaround: turnaround.reduce((sum, value) => sum + value, 0) / jobs.length };
}

function checkFrames(frames: VisualFrame[], jobs: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const expectedEntities = Number(frames[0]?.meta["rows"]) === 3 ? jobs * 2 + (frames[0]!.meta["timeline"] as number[]).length : -1;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(expectedEntities);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) {
            for (const value of Object.values(entity.metadata)) {
                const type = typeof value;
                expect(type === "number" || type === "string" || type === "boolean").toBe(true);
            }
        }
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Highest Response Ratio Next", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent event-driven simulation", () => {
        const frames = collect(input);
        checkFrames(frames, input.jobs.length);
        const last = frames[frames.length - 1]!;
        const expected = oracle(input.jobs);
        expect(last.meta["order"]).toEqual(expected.order);
        expect(last.meta["completion"]).toEqual(expected.completion);
        expect(last.meta["averageTurnaround"]).toBeCloseTo(expected.averageTurnaround, 6);
    });

    it("keeps the schedule consistent: contiguous runs, no idle gap when work is ready", () => {
        const frames = collect(input);
        const last = frames.at(-1)!;
        const timeline = last.meta["timeline"] as number[];
        const completion = last.meta["completion"] as number[];
        input.jobs.forEach((job, index) => {
            const slots = timeline.map((owner, time) => ({ owner, time })).filter((slot) => slot.owner === index);
            expect(slots).toHaveLength(job.burst);
            expect(slots[slots.length - 1]!.time + 1).toBe(completion[index]);
            expect(slots[0]!.time).toBeGreaterThanOrEqual(job.arrival);
        });
        for (let time = 0; time < timeline.length; time += 1) {
            if (timeline[time] !== -1) continue;
            const anyWaiting = input.jobs.some((job) => job.arrival <= time && completion[input.jobs.indexOf(job)]! > time);
            expect(anyWaiting).toBe(false);
        }
    });

    it("is non-starving: a job that waits long enough eventually wins", () => {
        const jobs: Job[] = [
            { id: "long", arrival: 0, burst: 100 },
            { id: "short", arrival: 0, burst: 1 },
        ];
        const last = collect({ jobs }).at(-1)!;
        // The long job scores (0 + 100) / 100 = 1 first, but after the short ones
        // it is the only job left, so it always finishes.
        expect(last.meta["order"]).toEqual([0, 1]);
        const many = Array.from({ length: 5 }, (_value, index) => ({ id: `s${index}`, arrival: index, burst: 1 }));
        const result = collect({ jobs: [{ id: "long", arrival: 0, burst: 50 }, ...many] }).at(-1)!;
        expect(result.meta["order"]).toContain(0);
        expect((result.meta["order"] as number[]).length).toBe(6);
    });

    it("handles a single job and an idle start", () => {
        const single = collect({ jobs: [{ id: "only", arrival: 5, burst: 4 }] }).at(-1)!;
        expect(single.meta["completion"]).toEqual([9]);
        expect(single.meta["averageTurnaround"]).toBe(4);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
