/**
 * motion-blur.test.ts - Independent shutter-interval integration oracle,
 * conservation of covered length, buffer bounds, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./motion-blur";

interface Input {
    start: number;
    end: number;
    radius: number;
    samples: number;
    width: number;
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Exact fraction of the shutter during which pixel x is covered, by interval length. */
function shutterFraction(x: number, start: number, end: number, radius: number): number {
    const center = x + 0.5;
    const delta = end - start;
    if (Math.abs(delta) < 1e-12) return Math.abs(center - start) <= radius ? 1 : 0;
    const lo = (center - radius - start) / delta;
    const hi = (center + radius - start) / delta;
    const a = Math.max(0, Math.min(lo, hi));
    const b = Math.min(1, Math.max(lo, hi));
    return Math.max(0, b - a);
}

function lastMeta(frames: VisualFrame[], key: string): unknown {
    return frames.at(-1)?.meta[key];
}

describe("Motion blur", () => {
    it("matches the exact shutter-interval integral within one sample", () => {
        const normalized = lastMeta(collect(), "normalized") as number[];
        const tolerance = 1 / input.samples + 1e-9;
        normalized.forEach((value, x) => {
            expect(Math.abs(value - shutterFraction(x, input.start, input.end, input.radius))).toBeLessThanOrEqual(tolerance);
        });
    });

    it("conserves the swept area: total intensity is about the disk width", () => {
        const normalized = lastMeta(collect(), "normalized") as number[];
        const total = normalized.reduce((sum, value) => sum + value, 0);
        expect(Math.abs(total - 2 * input.radius)).toBeLessThan(0.25);
    });

    it("keeps raw counts integral and bounded by the sample count", () => {
        const buffer = lastMeta(collect(), "buffer") as number[];
        for (const count of buffer) {
            expect(Number.isInteger(count)).toBe(true);
            expect(count).toBeGreaterThanOrEqual(0);
            expect(count).toBeLessThanOrEqual(input.samples);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(2 * input.width);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_line, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
