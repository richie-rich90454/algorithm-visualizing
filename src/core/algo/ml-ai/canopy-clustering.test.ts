/** canopy-clustering.test.ts - Independent canopy oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./canopy-clustering";
import type { VisualFrame } from "@/types";

type Point = [number, number];
interface Input {
    points: Point[];
    loose: number;
    tight: number;
}

/** Independent implementation of the two-threshold canopy procedure. */
function oracle(input: Input): number[][] {
    const available = input.points.map((_point, index) => index);
    const canopies: number[][] = [];
    while (available.length > 0) {
        const center = available[0]!;
        const loose: number[] = [];
        const tight: number[] = [];
        input.points.forEach((point, index) => {
            const distance = Math.hypot(point[0] - input.points[center]![0], point[1] - input.points[center]![1]);
            if (distance <= input.loose) {
                loose.push(index);
            }
            if (distance <= input.tight) {
                tight.push(index);
            }
        });
        canopies.push([center, ...loose.filter((member) => member !== center)]);
        for (let i = available.length - 1; i >= 0; i -= 1) {
            if (tight.includes(available[i]!)) {
                available.splice(i, 1);
            }
        }
    }
    return canopies;
}

function checkFrames(frames: VisualFrame[], pointCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(pointCount);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber!);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("CanopyClustering", () => {
    it("matches an independent canopy oracle and respects both radii", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { points: [[0, 0], [10, 10], [0.5, 0.5], [9.5, 9.5]], loose: 3, tight: 1 },
            { points: [[0, 0], [1, 0], [2, 0], [3, 0]], loose: 1.5, tight: 1.5 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.points.length);
            const finalCanopies = frames[frames.length - 1]?.meta["canopies"] as number[][];
            expect(finalCanopies).toEqual(oracle(input));
            for (const canopy of finalCanopies) {
                expect(canopy.length).toBeGreaterThan(0);
                for (const member of canopy) {
                    const center = input.points[canopy[0]!]!;
                    const point = input.points[member]!;
                    expect(Math.hypot(point[0] - center[0], point[1] - center[1])).toBeLessThanOrEqual(input.loose + 1e-9);
                }
            }
        }
    });

    it("allows overlapping canopies when the loose radius exceeds the tight one", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const canopies = frames[frames.length - 1]?.meta["canopies"] as number[][];
        const counts = new Map<number, number>();
        for (const canopy of canopies) {
            for (const member of canopy) {
                counts.set(member, (counts.get(member) ?? 0) + 1);
            }
        }
        expect([...counts.values()].some((count) => count > 1)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => frame.meta["canopies"]);
        const second = [...mod.run(input)].map((frame) => frame.meta["canopies"]);
        expect(first).toEqual(second);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
