/**
 * bounded-model-checking.test.ts – Companion test for Bounded Model Checking.
 *
 * The oracle is a breadth-first exploration of the concrete transition graph,
 * which is completely independent of the SAT encoding used by the module.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import bmc from "./bounded-model-checking";

const NEXT: Record<number, number[]> = { 0: [1], 1: [2], 2: [3], 3: [3] };

function earliestViolation(bound: number): number | null {
    const depth = new Map<number, number>([[0, 0]]);
    const queue: number[] = [0];
    while (queue.length > 0) {
        const state = queue.shift() as number;
        const d = depth.get(state) ?? 0;
        if (state === 3) return d;
        if (d === bound) continue;
        for (const next of NEXT[state] ?? []) {
            if (!depth.has(next)) {
                depth.set(next, d + 1);
                queue.push(next);
            }
        }
    }
    return null;
}

function collect(bound: number): VisualFrame[] {
    return [...bmc.run({ bound })];
}

describe("Bounded Model Checking", () => {
    it("yields a well-formed first frame", () => {
        const first = bmc.run(bmc.defaultInput).next();
        expect(first.done).toBe(false);
        const frame = first.value;
        expect(frame?.stepNumber).toBe(0);
        expect(Array.isArray(frame?.entities)).toBe(true);
        expect(frame?.entities.length).toBe(4);
        expect(Array.isArray(frame?.edges)).toBe(true);
        expect(typeof frame?.description).toBe("string");
        expect(frame?.layout).toBe("array");
        expect(typeof frame?.meta).toBe("object");
        expect(frame?.codeLineNumber).toBe(0);
    });

    it("finds the earliest violation and matches the BFS oracle", () => {
        const oracle = earliestViolation(3);
        const frames = collect(3);
        const last = frames[frames.length - 1];
        expect(oracle).toBe(3);
        expect(last?.meta.satisfiable).toBe(true);
        expect(last?.meta.counterexampleDepth).toBe(oracle);
        expect(last?.meta.trace).toBe("0 -> 1 -> 2 -> 3");
    });

    it("reports bounded safety when the bound is too small", () => {
        const oracle = earliestViolation(2);
        const frames = collect(2);
        const last = frames[frames.length - 1];
        expect(oracle).toBeNull();
        expect(last?.meta.satisfiable).toBe(false);
        expect(last?.meta.counterexampleDepth).toBeNull();
    });

    it("terminates and keeps every code line in range", () => {
        const frames = collect(3);
        const lines = bmc.pseudocode ?? [];
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(lines.length);
        }
    });

    it("references every pseudocode line", () => {
        const frames = collect(3);
        const lines = bmc.pseudocode ?? [];
        const seen = new Set(frames.map((frame) => frame.codeLineNumber as number));
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect(3))).toBe(JSON.stringify(collect(3)));
    });
});
