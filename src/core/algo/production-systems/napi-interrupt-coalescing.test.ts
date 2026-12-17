/**
 * napi-interrupt-coalescing.test.ts - Independent replay, coalescing bounds,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./napi-interrupt-coalescing";
import type { VisualFrame } from "@/types";

interface Input {
    arrivals: number[];
    budget: number;
}

interface Totals {
    interrupts: number;
    polls: number;
    processed: number;
}

/** Independent replay of the NAPI rules. */
function replay(arrivals: number[], budget: number): Totals {
    let pending = 0;
    let scheduled = false;
    let interrupts = 0;
    let polls = 0;
    let processed = 0;
    let index = 0;
    while (index < arrivals.length || pending > 0 || scheduled) {
        pending += index < arrivals.length ? arrivals[index]! : 0;
        if (pending > 0 && !scheduled) {
            scheduled = true;
            interrupts += 1;
        }
        if (scheduled) {
            const take = Math.min(budget, pending);
            pending -= take;
            processed += take;
            polls += 1;
            if (pending === 0) scheduled = false;
        }
        index += 1;
    }
    return { interrupts, polls, processed };
}

/** Number of ticks that deliver at least one packet. */
function arrivalTicks(arrivals: number[]): number {
    return arrivals.filter((incoming) => incoming > 0).length;
}

function finalTotals(input: Input): { frames: VisualFrame[]; totals: Totals } {
    const frames = [...mod.run(input)];
    const meta = frames[frames.length - 1]!.meta;
    return {
        frames,
        totals: {
            interrupts: Number(meta["interrupts"]),
            polls: Number(meta["polls"]),
            processed: Number(meta["processed"]),
        },
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("NAPI interrupt coalescing", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent replay", () => {
        const { frames, totals } = finalTotals(input);
        checkFrames(frames);
        expect(totals).toEqual(replay(input.arrivals, input.budget));
    });

    it("never loses a packet and never interrupts more than once per arrival tick", () => {
        for (const budget of [1, 2, 3, 7, 50]) {
            const { totals } = finalTotals({ ...input, budget });
            const total = input.arrivals.reduce((sum, count) => sum + count, 0);
            expect(totals.processed).toBe(total);
            expect(totals.interrupts).toBeLessThanOrEqual(arrivalTicks(input.arrivals));
            expect(totals.polls).toBeGreaterThanOrEqual(totals.interrupts);
            expect(totals.polls).toBeLessThanOrEqual(total);
        }
    });

    it("uses one poll per packet at budget one and one poll per arrival tick with a large budget", () => {
        const total = input.arrivals.reduce((sum, count) => sum + count, 0);
        expect(finalTotals({ ...input, budget: 1 }).totals.polls).toBe(total);
        const large = finalTotals({ ...input, budget: 100 }).totals;
        expect(large.polls).toBe(arrivalTicks(input.arrivals));
        expect(large.interrupts).toBe(arrivalTicks(input.arrivals));
    });

    it("does not increase polls when the budget grows", () => {
        let previous = Number.POSITIVE_INFINITY;
        for (const budget of [1, 2, 3, 4, 8, 16]) {
            const polls = finalTotals({ ...input, budget }).totals.polls;
            expect(polls).toBeLessThanOrEqual(previous);
            previous = polls;
        }
    });

    it("is deterministic and references every pseudocode line", () => {
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        const referenced = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
