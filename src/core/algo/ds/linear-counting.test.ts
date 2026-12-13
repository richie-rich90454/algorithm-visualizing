/**
 * linear-counting.test.ts – Accuracy, idempotence, and frame invariants for the
 * linear counting estimator.
 */

import { describe, expect, it } from "vitest";
import linearCounting from "./linear-counting";
import type { VisualFrame } from "@/types";

function collect(input: unknown = linearCounting.defaultInput): VisualFrame[] {
    return [...linearCounting.run(input)];
}

describe("LinearCounting", () => {
    const frames = collect();

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(linearCounting.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            (linearCounting.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("keeps the empty-counter count non-increasing", () => {
        let previous = Infinity;
        for (const frame of frames) {
            const zeros = Number(frame.meta.zeros);
            expect(zeros).toBeLessThanOrEqual(previous);
            previous = zeros;
        }
    });

    it("estimates the exact distinct count within a documented tolerance", () => {
        const input = linearCounting.defaultInput as { items: string[] };
        const exact = new Set(input.items).size;
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.exact).toBe(exact);
        const estimate = Number(last.meta.estimate);
        expect(Math.abs(estimate - exact) / exact).toBeLessThan(0.3);
    });

    it("is idempotent on duplicate items and deterministic", () => {
        const input = linearCounting.defaultInput as { items: string[]; bits: number };
        const duplicated = [...input.items, ...input.items, ...input.items];
        const twice = collect({ ...input, items: duplicated });
        const once = collect(input);
        const lastOf = (run: VisualFrame[]): VisualFrame => run[run.length - 1] as VisualFrame;
        expect(lastOf(twice).meta.estimate).toBe(lastOf(once).meta.estimate);
        expect(twice[twice.length - 1]?.entities.map((entity) => entity.label)).toEqual(
            once[once.length - 1]?.entities.map((entity) => entity.label),
        );
        expect(JSON.stringify(collect())).toBe(JSON.stringify(frames));
    });
});
