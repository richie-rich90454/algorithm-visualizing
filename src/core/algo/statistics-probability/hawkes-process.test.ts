/**
 * hawkes-process.test.ts - Independent thinning reference, event invariants, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hawkes-process";
import type { VisualFrame } from "@/types";

interface Input {
    mu: number;
    alpha: number;
    beta: number;
    horizon: number;
    seed: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Independent Ogata thinning with the same seeded uniform draws. */
function reference(input: Input): {
    events: number[];
    accepted: number;
    rejected: number;
    draws: number;
} {
    const rng = makeRng(input.seed);
    const events: number[] = [];
    let t = 0;
    let bound = input.mu;
    let accepted = 0;
    let rejected = 0;
    let draws = 0;
    const intensityAt = (time: number): number => {
        let total = input.mu;
        for (const event of events) {
            total += input.alpha * Math.exp(-input.beta * (time - event));
        }
        return total;
    };
    for (let iter = 0; iter < 5000; iter += 1) {
        const draw = -Math.log(1 - rng()) / Math.max(bound, 1e-12);
        const candidate = t + draw;
        if (candidate > input.horizon) {
            break;
        }
        draws += 1;
        const trueLambda = intensityAt(candidate);
        const u = rng();
        if (u * bound <= trueLambda) {
            events.push(candidate);
            t = candidate;
            accepted += 1;
            bound = intensityAt(candidate);
        } else {
            t = candidate;
            bound = trueLambda;
            rejected += 1;
        }
    }
    return { events, accepted, rejected, draws };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Array.isArray(frame.meta["events"])).toBe(true);
        expect(Number(frame.meta["bound"])).toBeGreaterThanOrEqual(0);
        for (const bar of frame.entities) {
            expect(Number(bar.metadata["gap"])).toBeGreaterThan(0);
        }
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("HawkesProcess", () => {
    it("matches an independent thinning reference event for event", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["events"]).toEqual(expected.events);
        expect(final?.["accepted"]).toBe(expected.accepted);
        expect(final?.["rejected"]).toBe(expected.rejected);
        expect(final?.["draws"]).toBe(expected.draws);
    });

    it("produces strictly increasing event times inside the horizon", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const events = frames[frames.length - 1]?.meta["events"] as number[];
        expect(events.length).toBeGreaterThan(0);
        for (let i = 0; i < events.length; i += 1) {
            const event = events[i] ?? 0;
            expect(event).toBeGreaterThan(0);
            expect(event).toBeLessThanOrEqual(input.horizon);
            if (i > 0) {
                expect(event).toBeGreaterThan(events[i - 1] ?? 0);
            }
        }
    });

    it("never lets the intensity bound fall below the baseline", () => {
        const input = mod.defaultInput as Input;
        for (const frame of mod.run(input)) {
            expect(Number(frame.meta["bound"])).toBeGreaterThanOrEqual(input.mu - 1e-12);
        }
    });

    it("is deterministic for a fixed seed", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
