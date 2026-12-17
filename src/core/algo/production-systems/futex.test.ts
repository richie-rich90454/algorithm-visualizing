/** futex.test.ts - Independent mutex model, invariants, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./futex";
import type { VisualFrame } from "@/types";

interface Op {
    thread: number;
    action: "lock" | "unlock";
}

/** Plain mutex with a FIFO wait queue, used as the independent model. */
function reference(schedule: Op[]): {
    events: string[];
    acquisitions: number;
    sleeps: number;
    wakes: number;
} {
    let owner: number | null = null;
    const waiters: number[] = [];
    const events: string[] = [];
    let acquisitions = 0;
    let sleeps = 0;
    let wakes = 0;
    for (const op of schedule) {
        if (op.action === "lock") {
            if (owner === null) {
                owner = op.thread;
                acquisitions += 1;
                events.push(`lock:${op.thread}:acquired`);
            } else {
                if (!waiters.includes(op.thread)) waiters.push(op.thread);
                sleeps += 1;
                events.push(`lock:${op.thread}:slept`);
            }
        } else if (owner === op.thread) {
            owner = null;
            events.push(`unlock:${op.thread}:released`);
            const next = waiters.shift();
            if (next !== undefined) {
                wakes += 1;
                events.push(`wake:${next}`);
                owner = next;
                acquisitions += 1;
                events.push(`retry:${next}:acquired`);
            }
        }
    }
    return { events, acquisitions, sleeps, wakes };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("array");
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(frame.entities.length);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const owner = Number(frame.meta["owner"]);
        const word = Number(frame.meta["word"]);
        expect(owner >= 0).toBe(word === 1);
    });
}

describe("futex", () => {
    it("matches the independent mutex model event by event", () => {
        const input = mod.defaultInput as { threads: number; schedule: Op[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input.schedule);
        const final = frames[frames.length - 1]!;
        expect(final.meta["events"]).toEqual(expected.events);
        expect(final.meta["acquisitions"]).toBe(expected.acquisitions);
        expect(final.meta["sleeps"]).toBe(expected.sleeps);
        expect(final.meta["wakes"]).toBe(expected.wakes);
        expect(final.meta["owner"]).toBe(-1);
        expect(final.meta["waiters"]).toEqual([]);
    });

    it("never lets two threads own the lock", () => {
        for (const scheduleLength of [4, 8, 16]) {
            const schedule = Array.from({ length: scheduleLength }, (_, i) => ({
                thread: i % 3,
                action: (i % 3 === 0 ? "lock" : i % 2 === 0 ? "unlock" : "lock") as
                    | "lock"
                    | "unlock",
            }));
            const frames = [...mod.run({ threads: 3, schedule })];
            for (const frame of frames) {
                const owner = Number(frame.meta["owner"]);
                expect(owner === -1 || (owner >= 0 && owner < 3)).toBe(true);
            }
        }
    });

    it("references every pseudocode line across the default run", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
