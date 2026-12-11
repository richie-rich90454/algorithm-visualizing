/**
 * o1-scheduler.test.ts - Independent priority-list simulation, accounting
 * properties, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./o1-scheduler";
import type { VisualFrame } from "@/types";

interface Proc {
    id: string;
    priority: number;
    burst: number;
}

interface Case {
    timeslice: number;
    processes: Proc[];
}

/** Re-simulate with one flat list and a linear maximum-priority scan. */
function reference(testCase: Case): { order: string[]; completion: number[]; time: number } {
    const priority = new Map(testCase.processes.map((process) => [process.id, process.priority]));
    const remaining = new Map(testCase.processes.map((process) => [process.id, process.burst]));
    let active = testCase.processes.map((process) => process.id);
    let expired: string[] = [];
    const completion = new Map<string, number>();
    const order: string[] = [];
    let time = 0;
    let guard = 0;
    while ([...remaining.values()].some((left) => left > 0) && guard < 100000) {
        guard += 1;
        if (active.length === 0) {
            active = expired;
            expired = [];
            if (active.length === 0) {
                break;
            }
        }
        let best = 0;
        for (let index = 1; index < active.length; index += 1) {
            if ((priority.get(active[index] as string) ?? 0) > (priority.get(active[best] as string) ?? 0)) {
                best = index;
            }
        }
        const id = active.splice(best, 1)[0] as string;
        const slice = Math.min(testCase.timeslice, remaining.get(id) ?? 0);
        time += slice;
        remaining.set(id, (remaining.get(id) ?? 0) - slice);
        if ((remaining.get(id) ?? 0) > 0) {
            expired.push(id);
        } else {
            completion.set(id, time);
            order.push(id);
        }
    }
    return {
        order,
        completion: testCase.processes.map((process) => completion.get(process.id) ?? 0),
        time,
    };
}

function checkFrames(frames: VisualFrame[], processCount: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(processCount);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(1);
        expect(frame.meta["cols"]).toBe(processCount);
        expect(Number(frame.meta["bitmap"])).toBeGreaterThanOrEqual(0);
    });
}

describe("O(1) Scheduler", () => {
    const cases: Case[] = [
        {
            timeslice: 2,
            processes: [
                { id: "P1", priority: 2, burst: 5 },
                { id: "P2", priority: 1, burst: 3 },
                { id: "P3", priority: 3, burst: 4 },
                { id: "P4", priority: 2, burst: 2 },
            ],
        },
        {
            timeslice: 3,
            processes: [
                { id: "A", priority: 0, burst: 7 },
                { id: "B", priority: 0, burst: 2 },
                { id: "C", priority: 4, burst: 1 },
            ],
        },
    ];

    it("matches an independent priority-list simulation", () => {
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.processes.length);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(testCase);
            expect(final?.["completionOrder"]).toEqual(expected.order);
            expect(final?.["completion"]).toEqual(expected.completion);
            expect(Number(final?.["time"])).toBe(expected.time);
        }
    });

    it("accounts for every unit of CPU time exactly once", () => {
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            const final = frames[frames.length - 1]?.meta;
            const timeline = final?.["timeline"] as string[];
            const total = timeline.reduce((sum, entry) => {
                const [range] = entry.split("@");
                const [start, end] = (range ?? "").split(":").pop()?.split("-") ?? [];
                return sum + (Number(end) - Number(start));
            }, 0);
            expect(total).toBe(testCase.processes.reduce((sum, process) => sum + process.burst, 0));
            expect(Number(final?.["time"])).toBe(total);
        }
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...mod.run(cases[0]!)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(cases[1]!)];
        const second = [...mod.run(cases[1]!)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
