/**
 * co-training.test.ts - Class means, label passing, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./co-training";
import type { VisualFrame } from "@/types";

function classMeans(values: number[], labels: number[], labeled: Set<number>): number[] {
    return [0, 1].map((cls) => {
        let sum = 0;
        let count = 0;
        for (const index of labeled) {
            if ((labels[index] ?? 0) === cls) {
                sum += values[index] ?? 0;
                count += 1;
            }
        }
        return count === 0 ? 0.5 : sum / count;
    });
}

function checkFrames(frames: VisualFrame[], n: number, rounds: number): void {
    expect(frames).toHaveLength(1 + rounds * 5 + 1);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities).toHaveLength(n);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("CoTraining", () => {
    it("recomputes class means from the current labeled sets", () => {
        const input = mod.defaultInput as {
            view1: number[];
            view2: number[];
            labels: number[];
            rounds: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.view1.length, input.rounds);
        for (const frame of frames) {
            const labeled1 = new Set(frame.meta["labeled1"] as number[]);
            const labeled2 = new Set(frame.meta["labeled2"] as number[]);
            expect(frame.meta["means1"]).toEqual(classMeans(input.view1, input.labels, labeled1));
            expect(frame.meta["means2"]).toEqual(classMeans(input.view2, input.labels, labeled2));
        }
    });

    it("passes each pseudo-label from one view to the other", () => {
        const input = mod.defaultInput as {
            view1: number[];
            view2: number[];
            labels: number[];
            rounds: number;
        };
        const frames = [...mod.run(input)];
        for (let round = 0; round < input.rounds; round += 1) {
            const means2Frame = frames[1 + round * 5 + 1]!;
            const pick1Frame = frames[1 + round * 5 + 2]!;
            const pick2Frame = frames[1 + round * 5 + 3]!;

            const picked1 = Number(pick1Frame.meta["picked1"]);
            if (picked1 >= 0) {
                const before = new Set(means2Frame.meta["labeled2"] as number[]);
                const after = new Set(pick1Frame.meta["labeled2"] as number[]);
                expect(before.has(picked1)).toBe(false);
                expect(after.has(picked1)).toBe(true);
            }

            const picked2 = Number(pick2Frame.meta["picked2"]);
            if (picked2 >= 0) {
                const before = new Set(pick1Frame.meta["labeled1"] as number[]);
                const after = new Set(pick2Frame.meta["labeled1"] as number[]);
                expect(before.has(picked2)).toBe(false);
                expect(after.has(picked2)).toBe(true);
            }

            const prev = frames[1 + round * 5]!;
            const next = frames[1 + round * 5 + 4]!;
            expect((next.meta["labeled1"] as number[]).length).toBeGreaterThanOrEqual(
                (prev.meta["labeled1"] as number[]).length,
            );
            expect((next.meta["labeled2"] as number[]).length).toBeGreaterThanOrEqual(
                (prev.meta["labeled2"] as number[]).length,
            );
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as { rounds: number };
        const a = [...mod.run(input)].map((frame) => frame.meta);
        const b = [...mod.run(input)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
