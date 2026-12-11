/**
 * k-best-assignments.test.ts – Brute-force ranking and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import kBestAssignments from "./k-best-assignments";

interface Task {
    cost: number[][];
    k: number;
}

const task = kBestAssignments.defaultInput as Task;

/** Enumerate every permutation and return the k cheapest assignment costs. */
function bruteForce(input: Task): number[] {
    const n = input.cost.length;
    const columns = Array.from({ length: n }, (_, i) => i);
    const totals: number[] = [];

    const permute = (prefix: number[], rest: number[]): void => {
        if (rest.length === 0) {
            let total = 0;
            for (let row = 0; row < n; row += 1) {
                total += input.cost[row]?.[prefix[row] as number] ?? 0;
            }
            totals.push(total);
            return;
        }
        for (let i = 0; i < rest.length; i += 1) {
            const next = rest[i] as number;
            permute(
                [...prefix, next],
                rest.filter((_, index) => index !== i),
            );
        }
    };
    permute([], columns);
    totals.sort((a, b) => a - b);
    return totals.slice(0, input.k);
}

/** Drain the generator, failing loudly if it never stops. */
function drain(): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of kBestAssignments.run(kBestAssignments.defaultInput)) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("KBestAssignments", () => {
    it("matches the brute-force k cheapest costs", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta.costs).toEqual(bruteForce(task));
    });

    it("emits well-formed matrix frames with sequential step numbers", () => {
        const frames = drain();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("matrix");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(7);
        });
    });

    it("terminates on the default input", () => {
        expect(() => drain()).not.toThrow();
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
