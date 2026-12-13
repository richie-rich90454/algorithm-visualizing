/**
 * grasp.test.ts – Oracle, shape, termination and determinism checks for GRASP.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./grasp";

const ITEMS = [
    { weight: 2, value: 3 },
    { weight: 3, value: 4 },
    { weight: 4, value: 5 },
    { weight: 5, value: 8 },
    { weight: 6, value: 9 },
    { weight: 7, value: 10 },
];
const CAPACITY = 12;

/** Brute-force oracle over every subset of the six items. */
function bruteForceOptimum(capacity: number): number {
    let best = 0;
    for (let mask = 0; mask < 1 << ITEMS.length; mask += 1) {
        let weight = 0;
        let value = 0;
        ITEMS.forEach((item, index) => {
            if (mask & (1 << index)) {
                weight += item.weight;
                value += item.value;
            }
        });
        if (weight <= capacity && value > best) {
            best = value;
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

describe("GRASP", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(4);
        checkShape(frames);
    });

    it("matches a brute-force knapsack oracle", () => {
        const oracle = bruteForceOptimum(CAPACITY);
        const last = collect()[collect().length - 1];
        expect(last?.meta["value"]).toBe(oracle);
        expect(last?.meta["weight"] as number).toBeLessThanOrEqual(CAPACITY);
    });

    it("keeps every frame feasible", () => {
        for (const frame of collect()) {
            expect(frame.meta["weight"] as number).toBeLessThanOrEqual(CAPACITY);
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ capacity: 8, restarts: 3, alpha: 0.4 }))).toBe(
            JSON.stringify(collect({ capacity: 8, restarts: 3, alpha: 0.4 })),
        );
    });
});
