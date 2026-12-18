/** group-commit.test.ts - Closed-form reference, batching bounds, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { simulateGroupCommit } from "./group-commit";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(rows * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Group commit", () => {
    it("matches the closed form for the ungrouped schedule", () => {
        const cases: Array<[number[], number]> = [
            [[0, 2, 3, 9, 10, 11, 20], 4],
            [[0, 0, 0, 0], 5],
            [[1, 2, 3, 4, 5], 1],
            [[10, 1, 30, 5], 3],
        ];
        for (const [arrivals, latency] of cases) {
            const result = simulateGroupCommit(arrivals, latency);
            result.noGroup.forEach((finish, i) => {
                let expected = 0;
                for (let j = 0; j <= i; j += 1)
                    expected = Math.max(expected, (arrivals[j] ?? 0) + (i - j + 1) * latency);
                expect(finish).toBe(expected);
            });
        }
    });

    it("never delays a transaction and never uses more flushes", () => {
        const arrivals = [0, 2, 3, 9, 10, 11, 20, 21, 40];
        const result = simulateGroupCommit(arrivals, 4);
        result.group.forEach((finish, i) => {
            expect(finish).toBeGreaterThanOrEqual(arrivals[i] ?? 0);
            expect(finish).toBeLessThanOrEqual(result.noGroup[i] ?? Infinity);
            if (i > 0) expect(finish).toBeGreaterThanOrEqual(result.group[i - 1] ?? 0);
        });
        expect(result.fsyncsGroup).toBe(result.batches.length);
        expect(result.fsyncsGroup).toBeLessThanOrEqual(result.fsyncsNoGroup);
        const covered = result.batches.flatMap((batch) => batch.members).sort((a, b) => a - b);
        expect(covered).toEqual(arrivals.map((_, i) => i));
        expect(simulateGroupCommit(arrivals, 4)).toEqual(result);
    });

    it("emits well-formed frames, references every line, and terminates", () => {
        const input = mod.defaultInput as { arrivals: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.arrivals.length);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(input)]).toEqual(frames);
    });
});
