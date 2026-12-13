/**
 * basin-hopping.test.ts – Oracle, shape, termination and determinism checks
 * for Basin Hopping.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./basin-hopping";

const SIZE = 40;

/** Independent statement of the energy used by the module. */
function energy(x: number): number {
    return 3 * Math.sin(x) + 0.08 * (x - 20) * (x - 20);
}

function isLocalMinimum(x: number): boolean {
    const here = energy(x);
    return (x === 0 || here <= energy(x - 1)) && (x === SIZE - 1 || here <= energy(x + 1));
}

/** Brute-force oracle: the global minimum over the whole domain. */
function bruteForceMinimum(): number {
    let best = 0;
    for (let x = 1; x < SIZE; x += 1) {
        if (energy(x) < energy(best)) {
            best = x;
        }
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
        expect(frame.entities.length).toBeGreaterThan(0);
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

describe("Basin Hopping", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(4);
        checkShape(frames);
    });

    it("only ever stands on local minima of the energy", () => {
        for (const frame of collect()) {
            const current = frame.meta["current"] as number;
            expect(isLocalMinimum(current), `x=${current} is not a local minimum`).toBe(true);
        }
    });

    it("matches a brute-force oracle on the default landscape", () => {
        const oracle = bruteForceMinimum();
        const frames = collect();
        const best = frames[frames.length - 1]?.meta["best"] as number;
        expect(isLocalMinimum(best)).toBe(true);
        expect(best).toBe(oracle);
        expect(energy(best)).toBeCloseTo(energy(oracle), 10);
    });

    it("never worsens the recorded best", () => {
        let previous = Number.POSITIVE_INFINITY;
        for (const frame of collect()) {
            const value = frame.meta["bestEnergy"] as number;
            expect(value).toBeLessThanOrEqual(previous + 1e-12);
            previous = value;
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ start: 7, iterations: 3, step: 4, temperature: 1.5 }))).toBe(
            JSON.stringify(collect({ start: 7, iterations: 3, step: 4, temperature: 1.5 })),
        );
    });
});
