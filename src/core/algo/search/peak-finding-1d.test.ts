/**
 * peak-finding-1d.test.ts – Minimum viable test for Peak Finding 1D.
 */

import { describe, expect, it } from "vitest";
import peakFinding1d from "./peak-finding-1d";

describe("PeakFinding1d", () => {
    it("yields at least one frame", () => {
        const generator = peakFinding1d.run(peakFinding1d.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = peakFinding1d.run(peakFinding1d.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("returns a genuine peak on random arrays", () => {
        let seed = 123;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const n = 1 + (rand() % 25);
            const arr = Array.from({ length: n }, () => rand() % 9);
            const frames = [...peakFinding1d.run(arr)];
            const i = frames[frames.length - 1]!.meta.peak as number;
            const left = i === 0 ? Number.NEGATIVE_INFINITY : (arr[i - 1] as number);
            const right = i === arr.length - 1 ? Number.NEGATIVE_INFINITY : (arr[i + 1] as number);
            expect(arr[i] as number).toBeGreaterThanOrEqual(left);
            expect(arr[i] as number).toBeGreaterThanOrEqual(right);
        }
    });

    it("runs the binary search to completion on a long array", () => {
        const arr = Array.from({ length: 1024 }, (_, i) => Math.abs(512 - i));
        const last = [...peakFinding1d.run(arr)].at(-1)!;
        expect(Number(last.meta.comparisons)).toBeGreaterThanOrEqual(10);
    });
});
