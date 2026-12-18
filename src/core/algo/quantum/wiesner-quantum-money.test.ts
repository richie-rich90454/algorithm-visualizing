/**
 * wiesner-quantum-money.test.ts - Genuine acceptance, basis-disturbance
 * probability, empirical forgery rate, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wiesner-quantum-money";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], bits: number): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities).toHaveLength(5 * bits);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(5);
        expect(frame.meta["cols"]).toBe(bits);
    });
}

function runCase(input: unknown, bits: number): Record<string, unknown> {
    const frames = [...mod.run(input)];
    checkFrames(frames, bits);
    return frames[frames.length - 1]!.meta as Record<string, unknown>;
}

describe("Wiesner Quantum Money", () => {
    it("always accepts a genuine bill", () => {
        for (let seed = 1; seed <= 20; seed += 1) {
            const meta = runCase({ bits: 8, seed, counterfeit: false }, 8);
            expect(meta["genuineAccepted"]).toBe(true);
            expect(meta["forgedAccepted"]).toBe(false);
            expect(meta["verified"]).toEqual(meta["serial"]);
        }
    });

    it("gives a forger probability one half per wrong basis", () => {
        const meta = runCase(mod.defaultInput, 8);
        const bases = meta["bases"] as string[];
        const guesses = meta["guesses"] as string[];
        const wrong = bases.filter((basis, index) => basis !== guesses[index]).length;
        expect(wrong).toBeGreaterThan(0);
        expect(meta["theoretical"]).toBeCloseTo(0.5 ** wrong, 12);
        expect(meta["forgedAccepted"]).toBe(false);
    });

    it("matches the theoretical forgery chance on average", () => {
        let accepted = 0;
        let expected = 0;
        const trials = 200;
        for (let seed = 1; seed <= trials; seed += 1) {
            const meta = runCase({ bits: 6, seed, counterfeit: true, measureBasis: "Z" }, 6);
            if (meta["forgedAccepted"]) accepted += 1;
            expected += Number(meta["theoretical"]);
        }
        expect(Math.abs(accepted / trials - expected / trials)).toBeLessThan(0.08);
    });

    it("references every pseudocode line in the default run", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
            mod.pseudocode?.length ?? 0,
        );
    });

    it("is deterministic across runs", () => {
        const first = runCase(
            { bits: 10, seed: 99, counterfeit: true, measureBasis: "random" },
            10,
        );
        const second = runCase(
            { bits: 10, seed: 99, counterfeit: true, measureBasis: "random" },
            10,
        );
        expect(first["outcomes"]).toEqual(second["outcomes"]);
        expect(first["verified"]).toEqual(second["verified"]);
        expect(first["forgedAccepted"]).toBe(second["forgedAccepted"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
    });
});
