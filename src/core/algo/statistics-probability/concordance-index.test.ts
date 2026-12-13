/**
 * concordance-index.test.ts - Independent pair enumeration, censoring edge
 * case, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./concordance-index";
import type { VisualFrame } from "@/types";

interface Input {
    times: number[];
    events: number[];
    risks: number[];
}

function reference(input: Input): { comparable: number; concordant: number; tied: number; cIndex: number } {
    let comparable = 0;
    let concordant = 0;
    let tied = 0;
    for (let i = 0; i < input.times.length; i += 1) {
        for (let j = i + 1; j < input.times.length; j += 1) {
            const earlier = (input.times[i] ?? 0) <= (input.times[j] ?? 0) ? i : j;
            const later = earlier === i ? j : i;
            if ((input.times[earlier] ?? 0) === (input.times[later] ?? 0)) continue;
            if ((input.events[earlier] ?? 0) !== 1) continue;
            comparable += 1;
            if ((input.risks[earlier] ?? 0) > (input.risks[later] ?? 0)) concordant += 1;
            else if ((input.risks[earlier] ?? 0) === (input.risks[later] ?? 0)) tied += 1;
        }
    }
    return {
        comparable,
        concordant,
        tied,
        cIndex: comparable === 0 ? 0.5 : (concordant + 0.5 * tied) / comparable,
    };
}

function checkFrames(frames: VisualFrame[], subjects: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(subjects);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBeLessThanOrEqual(1);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number(frame.meta["cIndex"])).toBeGreaterThanOrEqual(0);
        expect(Number(frame.meta["cIndex"])).toBeLessThanOrEqual(1);
    });
}

describe("concordance index", () => {
    it("matches an independent pair enumeration", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.times.length);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["comparable"])).toBe(expected.comparable);
        expect(Number(final?.["concordant"])).toBe(expected.concordant);
        expect(Number(final?.["tied"])).toBe(expected.tied);
        expect(Number(final?.["cIndex"])).toBeCloseTo(expected.cIndex, 12);
    });

    it("returns the neutral value when no pair is comparable", () => {
        const input = { times: [1, 2, 3], events: [0, 0, 0], risks: [1, 2, 3] };
        const frames = [...mod.run(input)];
        checkFrames(frames, 3);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["comparable"])).toBe(0);
        expect(Number(final?.["cIndex"])).toBe(0.5);
    });

    it("counts a tied risk as half a concordance", () => {
        const input = { times: [1, 2], events: [1, 1], risks: [0.5, 0.5] };
        const final = [...mod.run(input)].pop()?.meta;
        expect(Number(final?.["comparable"])).toBe(1);
        expect(Number(final?.["tied"])).toBe(1);
        expect(Number(final?.["cIndex"])).toBe(0.5);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
