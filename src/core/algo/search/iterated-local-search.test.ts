/**
 * iterated-local-search.test.ts – Oracle, shape, termination and determinism
 * checks for Iterated Local Search.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./iterated-local-search";

const SIZE = 30;

/** Independent statement of the objective used by the module. */
function objective(x: number): number {
    return 0.1 * (x - 15) * (x - 15) + 8 * Math.sin(x);
}

/** Brute-force oracle: the global minimum over the whole domain. */
function bruteForceMinimum(): number {
    let best = 0;
    for (let x = 1; x < SIZE; x += 1) {
        if (objective(x) < objective(best)) {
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
        for (const entity of frame.entities) {
            expect(entity.id.length).toBeGreaterThan(0);
            expect(entity.metadata).toBeTypeOf("object");
        }
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Iterated Local Search", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(4);
        checkShape(frames);
        expect(frames[frames.length - 1]?.meta["best"]).toBeTypeOf("number");
    });

    it("matches a brute-force oracle on the default landscape", () => {
        const oracle = bruteForceMinimum();
        const last = collect()[collect().length - 1];
        const best = last?.meta["best"] as number;
        expect(best).toBe(oracle);
        expect(objective(best)).toBeCloseTo(objective(oracle), 10);
    });

    it("never worsens the incumbent best", () => {
        let previous = Number.POSITIVE_INFINITY;
        for (const frame of collect()) {
            const value = objective(frame.meta["best"] as number);
            expect(value).toBeLessThanOrEqual(previous + 1e-12);
            previous = value;
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ start: 3, iterations: 4, kick: 2 }))).toBe(
            JSON.stringify(collect({ start: 3, iterations: 4, kick: 2 })),
        );
    });
});
