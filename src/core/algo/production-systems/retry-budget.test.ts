/** retry-budget.test.ts - Independent simulation, budget cap, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./retry-budget";
import type { VisualFrame } from "@/types";

interface Config {
    outcomes: boolean[];
    budget: number;
    retryCost: number;
    successCredit: number;
    cap: number;
}

/** Straightforward simulation used as the oracle. */
function simulate(cfg: Config) {
    let budget = cfg.budget;
    let retries = 0;
    let rejected = 0;
    let successes = 0;
    for (const ok of cfg.outcomes) {
        if (ok) {
            successes += 1;
            budget = Math.min(cfg.cap, budget + cfg.successCredit);
        } else if (budget >= cfg.retryCost) {
            retries += 1;
            budget -= cfg.retryCost;
        } else {
            rejected += 1;
        }
    }
    return { budget, retries, rejected, successes };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("RetryBudget", () => {
    it("matches an independent simulation", () => {
        const cfg = mod.defaultInput as Config;
        const frames = [...mod.run(cfg)];
        checkFrames(frames);
        const expected = simulate(cfg);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["retries"]).toBe(expected.retries);
        expect(meta?.["rejected"]).toBe(expected.rejected);
        expect(meta?.["successes"]).toBe(expected.successes);
        expect(Number(meta?.["budget"])).toBeCloseTo(expected.budget, 9);
        expect(expected.rejected).toBeGreaterThan(0);
    });

    it("never exceeds the configured cap", () => {
        const cfg = { ...(mod.defaultInput as Config), cap: 4 };
        const frames = [...mod.run(cfg)];
        checkFrames(frames);
        for (const frame of frames) {
            expect(Number(frame.meta["budget"])).toBeLessThanOrEqual(cfg.cap + 1e-9);
        }
    });

    it("produces identical frames on repeated runs", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
