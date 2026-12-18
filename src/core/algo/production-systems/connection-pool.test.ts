/**
 * connection-pool.test.ts - Tick-by-tick reference, invariants, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./connection-pool";
import type { VisualFrame } from "@/types";

type Request = { id: string; time: number; hold: number };

function checkFrames(frames: VisualFrame[], columns: number, maxSize: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(columns * 2);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const busy = frame.entities.filter(
            (e) => e.metadata["row"] === 0 && e.metadata["busy"] === true,
        );
        expect(busy.length).toBeLessThanOrEqual(maxSize);
        expect(Number(frame.meta["peak"])).toBeLessThanOrEqual(maxSize);
    });
}

/** Independent tick-by-tick simulation of the same pool policy. */
function reference(maxSize: number, timeout: number, requests: Request[]) {
    const sorted = [...requests].sort((a, b) => a.time - b.time);
    const busy: Array<{ id: string; releaseAt: number }> = [];
    const waiters: Array<{ id: string; deadline: number; hold: number }> = [];
    const accepted: string[] = [];
    const rejected: string[] = [];
    let index = 0;
    const maxTime =
        Math.max(0, ...sorted.map((r) => r.time)) +
        sorted.reduce((sum, r) => sum + r.hold, 0) +
        timeout +
        2;
    for (let t = 0; t <= maxTime; t += 1) {
        for (let i = busy.length - 1; i >= 0; i -= 1) {
            if (busy[i]!.releaseAt <= t) busy.splice(i, 1);
        }
        while (waiters.length > 0) {
            const waiter = waiters[0]!;
            if (t >= waiter.deadline) {
                rejected.push(waiters.shift()!.id);
                continue;
            }
            if (busy.length >= maxSize) break;
            waiters.shift();
            busy.push({ id: waiter.id, releaseAt: t + waiter.hold });
            accepted.push(waiter.id);
        }
        while (index < sorted.length && sorted[index]!.time === t) {
            const request = sorted[index]!;
            index += 1;
            if (busy.length < maxSize) {
                busy.push({ id: request.id, releaseAt: t + request.hold });
                accepted.push(request.id);
            } else if (timeout <= 0) {
                rejected.push(request.id);
            } else {
                waiters.push({ id: request.id, deadline: t + timeout, hold: request.hold });
            }
        }
    }
    return { accepted: accepted.sort(), rejected: rejected.sort() };
}

describe("Connection Pool", () => {
    it("matches an independent tick-by-tick reference", () => {
        const cases: Array<{ maxSize: number; timeout: number; requests: Request[] }> = [
            {
                maxSize: 2,
                timeout: 3,
                requests: [
                    { id: "r0", time: 0, hold: 5 },
                    { id: "r1", time: 0, hold: 2 },
                    { id: "r2", time: 1, hold: 4 },
                    { id: "r3", time: 1, hold: 1 },
                    { id: "r4", time: 2, hold: 1 },
                ],
            },
            {
                maxSize: 1,
                timeout: 1,
                requests: [
                    { id: "a", time: 0, hold: 4 },
                    { id: "b", time: 1, hold: 1 },
                    { id: "c", time: 2, hold: 1 },
                    { id: "d", time: 6, hold: 1 },
                ],
            },
            {
                maxSize: 3,
                timeout: 5,
                requests: [
                    { id: "x", time: 0, hold: 1 },
                    { id: "y", time: 0, hold: 1 },
                    { id: "z", time: 0, hold: 6 },
                    { id: "w", time: 1, hold: 2 },
                ],
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(
                frames,
                Math.max(testCase.maxSize, testCase.requests.length),
                testCase.maxSize,
            );
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(testCase.maxSize, testCase.timeout, testCase.requests);
            expect([...(final?.["accepted"] as string[])].sort()).toEqual(expected.accepted);
            expect([...(final?.["rejected"] as string[])].sort()).toEqual(expected.rejected);
        }
    });

    it("partitions every request into accepted or rejected exactly once", () => {
        const requests: Request[] = [
            { id: "p", time: 0, hold: 3 },
            { id: "q", time: 0, hold: 3 },
            { id: "r", time: 0, hold: 3 },
            { id: "s", time: 1, hold: 1 },
        ];
        const frames = [...mod.run({ maxSize: 2, timeout: 2, requests })];
        checkFrames(frames, 4, 2);
        const final = frames[frames.length - 1]?.meta;
        const all = [...(final?.["accepted"] as string[]), ...(final?.["rejected"] as string[])];
        expect(all.sort()).toEqual(requests.map((r) => r.id).sort());
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
