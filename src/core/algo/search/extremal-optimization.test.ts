/**
 * extremal-optimization.test.ts – Oracle, shape, termination and determinism
 * checks for Extremal Optimization.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./extremal-optimization";

const SPINS = 10;

function couplings(): number[][] {
    const j: number[][] = Array.from({ length: SPINS }, () => new Array<number>(SPINS).fill(0));
    for (let a = 0; a < SPINS; a += 1) {
        for (let b = a + 1; b < SPINS; b += 1) {
            const value = ((a * 7 + b * 13) % 5) - 2;
            j[a]![b] = value;
            j[b]![a] = value;
        }
    }
    return j;
}

const J = couplings();

function energy(spins: number[]): number {
    let total = 0;
    for (let a = 0; a < spins.length; a += 1) {
        for (let b = a + 1; b < spins.length; b += 1) {
            total -= (J[a]![b] as number) * (spins[a] as number) * (spins[b] as number);
        }
    }
    return total;
}

/** Independent oracle: brute force over all 2^10 spin configurations. */
function optimalEnergy(): number {
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << SPINS; mask += 1) {
        const spins = Array.from({ length: SPINS }, (_, index) => (mask & (1 << index) ? 1 : -1));
        best = Math.min(best, energy(spins));
    }
    return best;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBe(SPINS);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Extremal Optimization", () => {
    it("emits well-formed frames and terminates", () => {
        checkShape(collect());
    });

    it("reports an energy that matches an independent evaluation", () => {
        for (const frame of collect()) {
            const spins = frame.meta["spins"] as number[];
            expect(spins.length).toBe(SPINS);
            expect(Math.abs(energy(spins) - (frame.meta["energy"] as number))).toBeLessThan(1e-9);
        }
    });

    it("never reports a best worse than the optimum or the start", () => {
        const frames = collect({ steps: 60 });
        const optimal = optimalEnergy();
        const bests = frames.map((frame) => frame.meta["best"] as number);
        expect(bests[0]).toBeLessThanOrEqual(frames[0]?.meta["energy"] as number);
        for (let index = 1; index < bests.length; index += 1) {
            expect(bests[index]).toBeLessThanOrEqual(bests[index - 1] as number);
        }
        expect(bests[bests.length - 1]).toBeGreaterThanOrEqual(optimal - 1e-9);
        expect(bests[bests.length - 1]).toBeLessThanOrEqual(bests[0] as number);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ steps: 12, tau: 2, seed: 5 }))).toBe(
            JSON.stringify(collect({ steps: 12, tau: 2, seed: 5 })),
        );
    });
});
