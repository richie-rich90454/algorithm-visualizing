/** error-budget-burn-rate.test.ts - Independent burn-rate oracle, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./error-budget-burn-rate";
import type { VisualFrame } from "@/types";

interface Config {
    bad: number[];
    requestsPerMinute: number;
    slo: number;
    longWindow: number;
    shortWindow: number;
    threshold: number;
}

/** Independent burn-rate computation with plain slices. */
function reference(config: Config) {
    const budget = 1 - config.slo;
    const longBurns: number[] = [];
    const shortBurns: number[] = [];
    const singles: boolean[] = [];
    const multis: boolean[] = [];
    for (let t = 0; t < config.bad.length; t += 1) {
        const longSlice = config.bad.slice(Math.max(0, t - config.longWindow + 1), t + 1);
        const shortSlice = config.bad.slice(Math.max(0, t - config.shortWindow + 1), t + 1);
        const longBurn =
            longSlice.reduce((a, b) => a + b, 0) /
            (longSlice.length * config.requestsPerMinute * budget);
        const shortBurn =
            shortSlice.reduce((a, b) => a + b, 0) /
            (shortSlice.length * config.requestsPerMinute * budget);
        longBurns.push(longBurn);
        shortBurns.push(shortBurn);
        singles.push(longBurn >= config.threshold);
        multis.push(longBurn >= config.threshold && shortBurn >= config.threshold);
    }
    return {
        longBurns,
        shortBurns,
        singleAlertMinutes: singles.filter(Boolean).length,
        multiAlertMinutes: multis.filter(Boolean).length,
    };
}

function checkFrames(frames: VisualFrame[], minutes: number): void {
    expect(frames.length).toBeGreaterThan(minutes);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(3 * minutes);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.meta["cols"]).toBe(minutes);
    });
}

describe("Error Budget Burn Rate", () => {
    it("matches an independent burn-rate oracle", () => {
        const config = mod.defaultInput as Config;
        const frames = [...mod.run(config)];
        checkFrames(frames, config.bad.length);
        const expected = reference(config);
        const final = frames[frames.length - 1]!.meta;
        expect(final["singleAlertMinutes"]).toBe(expected.singleAlertMinutes);
        expect(final["multiAlertMinutes"]).toBe(expected.multiAlertMinutes);
        expect(final["longBurns"]).toEqual(expected.longBurns);
        expect(final["shortBurns"]).toEqual(expected.shortBurns);
        expect(final["maxLongBurn"]).toBe(Math.max(...expected.longBurns));
    });

    it("clears the multi-window page before the single-window page", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["multiAlertMinutes"])).toBeLessThan(
            Number(final["singleAlertMinutes"]),
        );
    });

    it("produces identical frames for the same input", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
