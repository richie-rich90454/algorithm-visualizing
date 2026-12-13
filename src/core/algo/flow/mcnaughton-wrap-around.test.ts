/**
 * mcnaughton-wrap-around.test.ts - Independent lower bound, schedule validity,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./mcnaughton-wrap-around";

interface Input {
    machines: number;
    jobs: number[];
}

interface Segment {
    machine: number;
    job: number;
    start: number;
    length: number;
}

/** The two lower bounds any schedule must respect. */
function lowerBound(input: Input): number {
    const total = input.jobs.reduce((sum, value) => sum + value, 0);
    return Math.max(Math.max(...input.jobs), Math.ceil(total / input.machines));
}

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

describe("McNaughton's Rule", () => {
    it("reaches the optimal makespan on the default input", () => {
        const input = mod.defaultInput as Input;
        const last = drain().at(-1) as VisualFrame;
        expect(last.meta.makespan).toBe(lowerBound(input));
        expect(last.meta.optimal).toBe(true);
    });

    it("places every job exactly once and never overloads a machine", () => {
        const input = mod.defaultInput as Input;
        const last = drain().at(-1) as VisualFrame;
        const segments = last.meta.segments as unknown as Segment[];
        const perJob = new Map<number, number>();
        const perMachine = new Map<number, number>();
        for (const segment of segments) {
            perJob.set(segment.job, (perJob.get(segment.job) ?? 0) + segment.length);
            perMachine.set(segment.machine, (perMachine.get(segment.machine) ?? 0) + segment.length);
            expect(segment.start).toBeGreaterThanOrEqual(0);
            expect(segment.start + segment.length).toBeLessThanOrEqual(last.meta.makespan as number);
        }
        input.jobs.forEach((value, job) => expect(perJob.get(job)).toBe(value));
        for (const load of perMachine.values()) expect(load).toBeLessThanOrEqual(last.meta.makespan as number);
    });

    it("keeps each machine's segments disjoint", () => {
        const last = drain().at(-1) as VisualFrame;
        const segments = last.meta.segments as unknown as Segment[];
        for (let machine = 0; machine < (last.meta.machines as number); machine += 1) {
            const row = segments.filter((segment) => segment.machine === machine).sort((a, b) => a.start - b.start);
            for (let i = 1; i < row.length; i += 1) {
                const previous = row[i - 1] as Segment;
                const current = row[i] as Segment;
                expect(current.start).toBeGreaterThanOrEqual(previous.start + previous.length);
            }
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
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
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
