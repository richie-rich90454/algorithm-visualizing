/**
 * erdos-gallai.test.ts – Property checks for the Erdős–Gallai test.
 *
 * The oracle is the Havel–Hakimi reduction, a different characterization of
 * the same decision problem.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import erdosGallai from "./erdos-gallai";

function havelHakimi(degrees: number[]): boolean {
    let sequence = [...degrees].sort((a, b) => b - a);
    while (sequence.length > 0) {
        const first = sequence.shift() ?? 0;
        if (first < 0 || first > sequence.length) {
            return false;
        }
        for (let i = 0; i < first; i += 1) {
            sequence[i] = (sequence[i] ?? 0) - 1;
        }
        if (sequence.some((value) => value < 0)) {
            return false;
        }
        sequence = sequence.filter((value) => value > 0).sort((a, b) => b - a);
    }
    return true;
}

function collect(degrees: number[]): VisualFrame[] {
    return [...erdosGallai.run({ degrees })];
}

describe("Erdős–Gallai Test", () => {
    it("agrees with Havel–Hakimi on a batch of sequences", () => {
        const cases = [
            [4, 3, 2, 2, 1],
            [3, 3, 3, 3],
            [3, 3, 2, 2, 2, 2],
            [0, 0, 0, 0],
            [2, 2, 2, 2],
            [5, 1, 1, 1, 1, 1],
            [1],
            [2, 2, 0],
            [6, 6, 6, 6, 6, 6, 6],
        ];
        for (const degrees of cases) {
            const frames = collect(degrees);
            expect(frames.at(-1)?.meta.graphical).toBe(havelHakimi(degrees));
        }
    });

    it("reports left and right exactly as the definition states", () => {
        const degrees = [4, 3, 2, 2, 1];
        const sorted = [...degrees].sort((a, b) => b - a);
        for (const frame of collect(degrees)) {
            if (typeof frame.meta.left !== "number" || typeof frame.meta.right !== "number") {
                continue;
            }
            const k = frame.meta.k as number;
            const left = sorted.slice(0, k).reduce((sum, value) => sum + value, 0);
            const right =
                k * (k - 1) + sorted.slice(k).reduce((sum, value) => sum + Math.min(value, k), 0);
            expect(frame.meta.left).toBe(left);
            expect(frame.meta.right).toBe(right);
        }
    });

    it("emits well-formed frames", () => {
        const frames = collect([4, 3, 2, 2, 1]);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(erdosGallai.pseudocode?.length ?? 0);
        });
        expect(new Set(frames.map((frame) => frame.codeLineNumber))).toEqual(
            new Set((erdosGallai.pseudocode ?? []).map((_, i) => i)),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect([4, 3, 2, 2, 1]);
        expect(frames.length).toBeLessThan(500);
        expect(JSON.stringify(frames)).toBe(
            JSON.stringify(collect([4, 3, 2, 2, 1])),
        );
    });
});
