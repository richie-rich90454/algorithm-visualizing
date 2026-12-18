/**
 * peak-finding-2d.test.ts – Minimum viable test for Peak Finding 2D.
 */

import { describe, expect, it } from "vitest";
import peakFinding2d from "./peak-finding-2d";

describe("PeakFinding2d", () => {
    it("yields at least one frame", () => {
        const generator = peakFinding2d.run(peakFinding2d.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = peakFinding2d.run(peakFinding2d.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("returns a genuine 2D peak on random grids", () => {
        let seed = 321;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const rows = 1 + (rand() % 6);
            const cols = 1 + (rand() % 6);
            const matrix = Array.from({ length: rows }, () =>
                Array.from({ length: cols }, () => rand() % 9),
            );
            const last = [...peakFinding2d.run({ matrix })].at(-1)!;
            const [r, c] = last.meta.peak as [number, number];
            const value = matrix[r]?.[c] as number;
            for (const [dr, dc] of [
                [-1, 0],
                [1, 0],
                [0, -1],
                [0, 1],
            ]) {
                const neighbor = matrix[r + dr]?.[c + dc];
                if (neighbor !== undefined) expect(value).toBeGreaterThanOrEqual(neighbor);
            }
        }
    });

    it("keeps climbing past the frame budget on a long uphill grid", () => {
        const cols = 100;
        const matrix = Array.from({ length: 100 }, (_, r) =>
            Array.from({ length: cols }, (_, c) => r * cols + c),
        );
        const last = [...peakFinding2d.run({ matrix })].at(-1)!;
        expect(last.meta.peak).toEqual([99, 99]);
    });
});
