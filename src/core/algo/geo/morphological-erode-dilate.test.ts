/**
 * morphological-erode-dilate.test.ts – Independent reference morphology,
 * subset/superset properties, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./morphological-erode-dilate";

type Grid = number[][];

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

const at = (grid: Grid, row: number, col: number): number => grid[row]?.[col] ?? 0;

/** Independent reference implementations of the two operations. */
function erodeReference(grid: Grid, radius: number): Grid {
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const out: Grid = grid.map((line) => line.map(() => 0));
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            let keep = 1;
            for (let dr = -radius; dr <= radius; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    if (at(grid, row + dr, col + dc) === 0) keep = 0;
                }
            }
            (out[row] as number[])[col] = keep;
        }
    }
    return out;
}

function dilateReference(grid: Grid, radius: number): Grid {
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const out: Grid = grid.map((line) => line.map(() => 0));
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            let grow = 0;
            for (let dr = -radius; dr <= radius; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    if (at(grid, row + dr, col + dc) === 1) grow = 1;
                }
            }
            (out[row] as number[])[col] = grow;
        }
    }
    return out;
}

const IMAGES: Grid[] = [
    [
        [0, 0, 0, 0, 0],
        [0, 1, 1, 1, 0],
        [0, 1, 0, 1, 0],
        [0, 1, 1, 1, 0],
        [0, 0, 0, 0, 0],
    ],
    [
        [0, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 1, 1, 0],
        [0, 0, 0, 0],
    ],
    [
        [1, 1, 1],
        [1, 1, 1],
        [1, 1, 1],
    ],
];

describe("Morphological Erosion and Dilation", () => {
    it("matches independent reference implementations", () => {
        for (const image of IMAGES) {
            for (const radius of [0, 1, 2]) {
                const frames = framesFor({ image, radius });
                const final = frames[frames.length - 1]!;
                expect(final.meta.eroded).toEqual(erodeReference(image, radius).flat());
                expect(final.meta.dilated).toEqual(dilateReference(image, radius).flat());
            }
        }
    });

    it("keeps erosion inside the source and dilation outside it", () => {
        for (const image of IMAGES) {
            const frames = framesFor({ image, radius: 1 });
            const final = frames[frames.length - 1]!;
            const source = image.flat();
            const eroded = final.meta.eroded as number[];
            const dilated = final.meta.dilated as number[];
            source.forEach((value, index) => {
                expect(eroded[index]).toBeLessThanOrEqual(value);
                expect(dilated[index]).toBeGreaterThanOrEqual(value);
            });
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(10);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("grid");
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(Number.isFinite(entity.x)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(200);
    });
});
