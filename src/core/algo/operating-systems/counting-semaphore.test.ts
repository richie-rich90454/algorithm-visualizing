/**
 * counting-semaphore.test.ts - Independent queue simulation, conservation
 * properties, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./counting-semaphore";
import type { VisualFrame } from "@/types";

type Op = { op: "wait" | "signal"; process: string };

interface Case {
    initial: number;
    operations: Op[];
}

/** Re-simulate the semaphore with a plain counter and FIFO array. */
function reference(testCase: Case): {
    count: number;
    blocked: string[];
    completed: string[];
    wakeLog: string[];
} {
    let count = testCase.initial;
    const blocked: string[] = [];
    const completed: string[] = [];
    const wakeLog: string[] = [];
    for (const operation of testCase.operations) {
        if (operation.op === "wait") {
            if (count > 0) {
                count -= 1;
                completed.push(operation.process);
            } else {
                blocked.push(operation.process);
            }
        } else if (blocked.length > 0) {
            const woken = blocked.shift() as string;
            wakeLog.push(woken);
            completed.push(woken);
        } else {
            count += 1;
        }
    }
    return { count, blocked, completed, wakeLog };
}

function checkFrames(frames: VisualFrame[], processes: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(processes + 1);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(2);
        expect(Number(frame.meta["count"])).toBeGreaterThanOrEqual(0);
        expect((frame.meta["blocked"] as string[]).length).toBeGreaterThanOrEqual(0);
    });
}

describe("Counting Semaphore", () => {
    const cases: Case[] = [
        {
            initial: 1,
            operations: [
                { op: "wait", process: "P1" },
                { op: "wait", process: "P2" },
                { op: "signal", process: "P1" },
                { op: "wait", process: "P3" },
                { op: "signal", process: "P2" },
                { op: "signal", process: "P3" },
                { op: "wait", process: "P4" },
                { op: "signal", process: "P4" },
            ],
        },
        {
            initial: 2,
            operations: [
                { op: "wait", process: "A" },
                { op: "wait", process: "B" },
                { op: "wait", process: "C" },
                { op: "signal", process: "A" },
                { op: "signal", process: "B" },
            ],
        },
    ];

    it("matches an independent queue simulation", () => {
        for (const testCase of cases) {
            const processes = new Set(testCase.operations.map((operation) => operation.process)).size;
            const frames = [...mod.run(testCase)];
            checkFrames(frames, processes);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(testCase);
            expect(final?.["count"]).toBe(expected.count);
            expect(final?.["blocked"]).toEqual(expected.blocked);
            expect(final?.["completed"]).toEqual(expected.completed);
            expect(final?.["wakeLog"]).toEqual(expected.wakeLog);
        }
    });

    it("never lets the count go negative and wakes blocked processes in FIFO order", () => {
        const testCase = cases[1]!;
        const frames = [...mod.run(testCase)];
        for (const frame of frames) {
            expect(Number(frame.meta["count"])).toBeGreaterThanOrEqual(0);
        }
        const wakeLog = frames[frames.length - 1]?.meta["wakeLog"] as string[];
        expect(wakeLog).toEqual(reference(testCase).wakeLog);
        expect(wakeLog).toEqual(["C"]);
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
