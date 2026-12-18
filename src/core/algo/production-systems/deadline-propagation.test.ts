/**
 * deadline-propagation.test.ts - Independent budget arithmetic, deadline
 * invariants, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./deadline-propagation";
import type { VisualFrame } from "@/types";

interface Hop {
    service: string;
    work: number;
    timeout: number;
}

function reference(
    deadline: number,
    hops: Hop[],
): { outcome: string; hop: number; now: number; remaining: number } {
    let now = 0;
    let remaining = deadline;
    for (let index = 0; index < hops.length; index += 1) {
        const hop = hops[index]!;
        const local = Math.min(now + remaining, now + hop.timeout);
        now += hop.work;
        remaining = local - now;
        if (remaining <= 0) {
            return { outcome: "timeout", hop: index, now, remaining };
        }
    }
    return { outcome: "ok", hop: hops.length - 1, now, remaining };
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(6);
        expect(frame.entities.length).toBe(rows * 6);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("DeadlinePropagation", () => {
    it("matches an independent budget computation, including a timeout", () => {
        const cases = [
            mod.defaultInput as { deadline: number; hops: Hop[] },
            {
                deadline: 50,
                hops: [
                    { service: "edge", work: 5, timeout: 40 },
                    { service: "db", work: 60, timeout: 30 },
                ],
            },
            {
                deadline: 120,
                hops: [
                    { service: "a", work: 10, timeout: 120 },
                    { service: "b", work: 10, timeout: 120 },
                ],
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.hops.length);
            const expected = reference(testCase.deadline, testCase.hops);
            const final = frames[frames.length - 1]!;
            expect(final.meta["outcome"]).toBe(expected.outcome);
            expect(Number(final.meta["now"])).toBeCloseTo(expected.now, 9);
            expect(Number(final.meta["remaining"])).toBeCloseTo(expected.remaining, 9);
            expect(final.meta["hop"]).toBe(expected.hop);
        }
    });

    it("never exceeds the global deadline or the per-hop timeout", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const deadline = Number(frame.meta["deadline"]);
            const local = Number(frame.meta["localDeadline"]);
            const now = Number(frame.meta["now"]);
            expect(local).toBeLessThanOrEqual(deadline + 1e-9);
            expect(local).toBeLessThanOrEqual(
                now + Number(frame.meta["timeout"] ?? Infinity) + 1e-9,
            );
            expect(Number(frame.meta["remaining"])).toBeLessThanOrEqual(deadline + 1e-9);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
