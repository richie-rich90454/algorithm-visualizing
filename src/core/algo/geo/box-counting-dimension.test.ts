/**
 * box-counting-dimension.test.ts – Independent box counts, known Sierpinski
 * dimension, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./box-counting-dimension";

type Pt = [number, number];

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 5000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(5000);
    return frames;
}

/** Independent occupied-box count using a set of integer keys. */
function referenceCounts(points: Pt[], levels: number): number[] {
    const counts: number[] = [];
    for (let k = 1; k <= levels; k += 1) {
        const boxes = 1 << k;
        const occupied = new Set<string>();
        for (const [x, y] of points) {
            const row = Math.min(boxes - 1, Math.max(0, Math.floor(y * boxes)));
            const col = Math.min(boxes - 1, Math.max(0, Math.floor(x * boxes)));
            occupied.add(`${row}:${col}`);
        }
        counts.push(occupied.size);
    }
    return counts;
}

const CASES: Pt[][] = [
    [
        [0.1, 0.1],
        [0.2, 0.7],
        [0.9, 0.9],
        [0.4, 0.4],
    ],
    [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [0.5, 0.5],
    ],
];

describe("Box-Counting Dimension", () => {
    it("matches independent occupied-box counts", () => {
        for (const points of CASES) {
            const frames = framesFor({ points });
            const counts = frames
                .filter((frame) => frame.codeLineNumber === 3)
                .map((frame) => frame.meta.occupied as number);
            expect(counts).toEqual(referenceCounts(points, 5));
        }
    });

    it("recovers the known Sierpinski dimension log 3 / log 2", () => {
        const frames = framesFor(mod.defaultInput);
        const final = frames[frames.length - 1]!;
        expect(final.meta.dimension as number).toBeCloseTo(Math.log(3) / Math.log(2), 6);
        const counts = frames
            .filter((frame) => frame.codeLineNumber === 3)
            .map((frame) => frame.meta.occupied as number);
        counts.forEach((count, index) => {
            expect(count).toBe(3 ** (index + 1));
        });
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(["point", "grid"]).toContain(frame.layout);
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(100);
    });
});
