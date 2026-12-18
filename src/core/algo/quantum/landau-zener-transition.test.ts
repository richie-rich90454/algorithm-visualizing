/**
 * landau-zener-transition.test.ts - Norm conservation, closed-form oracle,
 * adiabatic and diabatic limits, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./landau-zener-transition";
import type { VisualFrame } from "@/types";

interface LandauInput {
    coupling: number;
    sweepRate: number;
    halfWidth: number;
    steps: number;
    sampleEvery: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const p0 = Number(frame.meta["p0"]);
        const p1 = Number(frame.meta["p1"]);
        expect(Math.abs(p0 + p1 - 1)).toBeLessThan(1e-9);
        expect(p0).toBeGreaterThanOrEqual(-1e-12);
        expect(p1).toBeGreaterThanOrEqual(-1e-12);
    });
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return frames[frames.length - 1]?.meta as Record<string, unknown>;
}

/** Closed-form Landau-Zener survival probability, independent of the module. */
function oracle(coupling: number, sweepRate: number): number {
    return Math.exp((-Math.PI * coupling * coupling) / (2 * sweepRate));
}

describe("LandauZenerTransition", () => {
    it("tracks the closed-form prediction and conserves probability", () => {
        const input = mod.defaultInput as LandauInput;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = finalMeta(frames);
        expect(meta["predicted"]).toBeCloseTo(oracle(input.coupling, input.sweepRate), 12);
        expect(
            Math.abs(Number(meta["simulated"]) - oracle(input.coupling, input.sweepRate)),
        ).toBeLessThan(0.05);
    });

    it("approaches the adiabatic limit for a slow sweep", () => {
        const frames = [
            ...mod.run({
                coupling: 0.8,
                sweepRate: 0.05,
                halfWidth: 30,
                steps: 900,
                sampleEvery: 30,
            }),
        ];
        checkFrames(frames);
        expect(Number(finalMeta(frames)["simulated"])).toBeLessThan(0.1);
    });

    it("approaches the diabatic limit for a fast sweep", () => {
        const frames = [
            ...mod.run({ coupling: 0.8, sweepRate: 8, halfWidth: 15, steps: 300, sampleEvery: 12 }),
        ];
        checkFrames(frames);
        expect(Number(finalMeta(frames)["simulated"])).toBeGreaterThan(0.8);
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
