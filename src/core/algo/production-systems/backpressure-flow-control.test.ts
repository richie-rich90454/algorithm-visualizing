/** backpressure-flow-control.test.ts - Reference simulation, invariants, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./backpressure-flow-control";
import type { VisualFrame } from "@/types";

function reference(capacity: number, arrivals: number[], service: number) {
    let credits = capacity;
    let queue = 0;
    let admitted = 0;
    let served = 0;
    let held = 0;
    for (const offer of arrivals) {
        const admit = Math.min(offer, credits);
        held += offer - admit;
        queue += admit;
        credits -= admit;
        admitted += admit;
        const drained = Math.min(queue, service);
        queue -= drained;
        credits += drained;
        served += drained;
    }
    return { admitted, served, held, queue, credits };
}

function checkFrames(frames: VisualFrame[], ticks: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(ticks);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const capacity = frame.meta["capacity"] as number;
        expect(frame.meta["queue"] as number).toBeLessThanOrEqual(capacity);
        expect(frame.meta["credits"]).toBe(capacity - (frame.meta["queue"] as number));
        expect(frame.meta["admitted"]).toBe(
            (frame.meta["served"] as number) + (frame.meta["queue"] as number),
        );
    });
}

describe("Backpressure Flow Control", () => {
    const cases = [
        { capacity: 5, arrivals: [3, 2, 4, 1, 5, 2, 3, 1], service: 2 },
        { capacity: 3, arrivals: [5, 5, 5, 5], service: 1 },
        { capacity: 10, arrivals: [1, 2, 3], service: 4 },
        { capacity: 2, arrivals: [0, 0, 0], service: 1 },
    ];

    it("matches an independent queue simulation", () => {
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames, c.arrivals.length);
            const final = frames.at(-1)!;
            const ref = reference(c.capacity, c.arrivals, c.service);
            expect(final.meta["served"]).toBe(ref.served);
            expect(final.meta["heldBack"]).toBe(ref.held);
            expect(final.meta["admitted"]).toBe(ref.admitted);
            expect(final.meta["queue"]).toBe(ref.queue);
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(cases[0])].map((f) => f.description);
        const b = [...mod.run(cases[0])].map((f) => f.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
