/**
 * bacterial-foraging.test.ts – Oracle, shape, termination and determinism
 * checks for Bacterial Foraging Optimization.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bacterial-foraging";

const SIZE = 30;

function objective(x: number): number {
    return (x - 9) * (x - 9) + 7 * Math.sin(x * 0.7) + 0.1 * x;
}

/** Independent oracle: dense grid scan of the same objective. */
function gridMinimum(): number {
    let best = Number.POSITIVE_INFINITY;
    for (let index = 0; index <= SIZE * 100; index += 1) {
        best = Math.min(best, objective(index / 100));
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
        expect(frame.entities.length).toBe(SIZE);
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

describe("Bacterial Foraging Optimization", () => {
    it("emits well-formed frames and terminates", () => {
        checkShape(collect());
    });

    it("improves on the start and lands near the global minimum", () => {
        const frames = collect();
        const bests = frames.map((frame) => frame.meta["best"] as number);
        for (let index = 1; index < bests.length; index += 1) {
            expect(bests[index]).toBeLessThanOrEqual(bests[index - 1] as number);
        }
        const final = bests[bests.length - 1] as number;
        expect(final).toBeLessThanOrEqual(bests[0] as number);
        expect(final).toBeLessThanOrEqual(gridMinimum() + 2);
        const last = frames[frames.length - 1];
        const position = last?.meta["bestPosition"] as number;
        expect(position).toBeGreaterThanOrEqual(0);
        expect(position).toBeLessThanOrEqual(SIZE - 1);
        expect(Math.abs(objective(position) - final)).toBeLessThan(1e-9);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(
            JSON.stringify(collect({ rounds: 2, reproductions: 3, chemotaxis: 5, dispersal: 0.3 })),
        ).toBe(
            JSON.stringify(collect({ rounds: 2, reproductions: 3, chemotaxis: 5, dispersal: 0.3 })),
        );
    });
});
