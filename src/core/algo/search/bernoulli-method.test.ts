/**
 * bernoulli-method.test.ts – Oracle, shape, termination and determinism checks
 * for Bernoulli's method.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bernoulli-method";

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

describe("Bernoulli's Method", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(4);
        checkShape(frames);
    });

    it("converges to the dominant root of known polynomials", () => {
        // [coefficients ascending, largest root magnitude]
        const cases: Array<[number[], number]> = [
            [[6, -5, 1], 3], // x² - 5x + 6 = (x - 2)(x - 3)
            [[-6, 11, -6, 1], 3], // (x - 1)(x - 2)(x - 3)
            [[2, -3, 1], 2], // (x - 1)(x - 2)
            [[-2, 1], 2], // x - 2
        ];
        for (const [coefficients, root] of cases) {
            const frames = collect({ coefficients, steps: 70, tolerance: 1e-9 });
            const last = frames[frames.length - 1];
            expect(
                Math.abs((last?.meta["ratio"] as number) - root),
                `${coefficients.join(",")}`,
            ).toBeLessThan(1e-3);
        }
    });

    it("reports the exact recurrence ratio for each term", () => {
        const frames = collect({ coefficients: [6, -5, 1], steps: 20 });
        // Independent recurrence for x² - 5x + 6.
        const u: number[] = [0, 1];
        for (let k = 2; k <= 12; k += 1) {
            u[k] = 5 * (u[k - 1] as number) - 6 * (u[k - 2] as number);
        }
        const ratioFrames = frames.filter(
            (frame) => frame.codeLineNumber === 3 && (frame.meta["term"] as number) <= 12,
        );
        expect(ratioFrames.length).toBeGreaterThan(5);
        for (const frame of ratioFrames) {
            const term = frame.meta["term"] as number;
            const expected = (u[term] as number) / (u[term - 1] as number);
            expect(Math.abs((frame.meta["ratio"] as number) - expected)).toBeLessThan(1e-9);
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ coefficients: [-6, 11, -6, 1], steps: 30 }))).toBe(
            JSON.stringify(collect({ coefficients: [-6, 11, -6, 1], steps: 30 })),
        );
    });
});
