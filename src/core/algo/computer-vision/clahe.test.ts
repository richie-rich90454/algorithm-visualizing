/**
 * clahe.test.ts – Independent CLIP + round-robin + bilinear oracle, range
 * property, frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./clahe";
import type { VisualFrame } from "@/types";

type Image = number[][];

const LEVELS = 8;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function range(index: number, tiles: number, size: number): [number, number] {
    const start = Math.floor((index * size) / tiles);
    const end = Math.max(start, Math.floor(((index + 1) * size) / tiles) - 1);
    return [start, end];
}

/** Independent bracketing of a coordinate between ascending centers. */
function blend(position: number, centers: number[]): { lo: number; hi: number; t: number } {
    const last = centers.length - 1;
    if (last <= 0 || position <= (centers[0] ?? 0)) {
        return { lo: 0, hi: 0, t: 0 };
    }
    if (position >= (centers[last] ?? 0)) {
        return { lo: last, hi: last, t: 0 };
    }
    let hi = 1;
    while (hi < last && (centers[hi] ?? 0) < position) {
        hi += 1;
    }
    const lo = hi - 1;
    const span = (centers[hi] ?? 0) - (centers[lo] ?? 0);
    return { lo, hi, t: span > 0 ? (position - (centers[lo] ?? 0)) / span : 0 };
}

/** Independent CLAHE with pass-based redistribution and a lerp helper. */
function oracleClahe(image: Image, clipLimit: number): Image {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const tilesY = Math.min(2, rows);
    const tilesX = Math.min(2, cols);
    const centersY = Array.from({ length: tilesY }, (_, ty) => {
        const [a, b] = range(ty, tilesY, rows);
        return (a + b) / 2;
    });
    const centersX = Array.from({ length: tilesX }, (_, tx) => {
        const [a, b] = range(tx, tilesX, cols);
        return (a + b) / 2;
    });

    const maps: number[][][] = [];
    for (let ty = 0; ty < tilesY; ty += 1) {
        maps[ty] = [];
        const [r0, r1] = range(ty, tilesY, rows);
        for (let tx = 0; tx < tilesX; tx += 1) {
            const [c0, c1] = range(tx, tilesX, cols);
            const histogram = new Array<number>(LEVELS).fill(0);
            let pixels = 0;
            for (let r = r0; r <= r1; r += 1) {
                for (let c = c0; c <= c1; c += 1) {
                    histogram[image[r]?.[c] ?? 0] = (histogram[image[r]?.[c] ?? 0] ?? 0) + 1;
                    pixels += 1;
                }
            }
            let excess = 0;
            for (let v = 0; v < LEVELS; v += 1) {
                if ((histogram[v] ?? 0) > clipLimit) {
                    excess += (histogram[v] ?? 0) - clipLimit;
                    histogram[v] = clipLimit;
                }
            }
            for (let pass = 0; excess > 0 && pass < clipLimit; pass += 1) {
                for (let v = 0; v < LEVELS && excess > 0; v += 1) {
                    if ((histogram[v] ?? 0) < clipLimit) {
                        histogram[v] = (histogram[v] ?? 0) + 1;
                        excess -= 1;
                    }
                }
            }
            const mapping = new Array<number>(LEVELS).fill(0);
            let cumulative = 0;
            for (let v = 0; v < LEVELS; v += 1) {
                cumulative += histogram[v] ?? 0;
                mapping[v] = Math.round((cumulative / Math.max(1, pixels)) * (LEVELS - 1));
            }
            maps[ty]![tx] = mapping;
        }
    }

    const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
    return image.map((row, r) => {
        const y = blend(r, centersY);
        return row.map((value, c) => {
            const x = blend(c, centersX);
            const top = lerp(maps[y.lo]?.[x.lo]?.[value] ?? 0, maps[y.lo]?.[x.hi]?.[value] ?? 0, x.t);
            const bottom = lerp(
                maps[y.hi]?.[x.lo]?.[value] ?? 0,
                maps[y.hi]?.[x.hi]?.[value] ?? 0,
                x.t,
            );
            return Math.max(0, Math.min(LEVELS - 1, Math.round(lerp(top, bottom, y.t))));
        });
    });
}

function finalImage(frames: VisualFrame[], rows: number, cols: number): Image {
    const last = frames[frames.length - 1]!;
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            const entity = last.entities.find((item) => item.id === `cell-${r}-${c}`);
            return Number(entity?.value ?? -1);
        }),
    );
}

describe("CLAHE", () => {
    const { image, clipLimit } = mod.defaultInput as { image: Image; clipLimit: number };

    it("matches an independent clip, redistribute, and interpolate oracle", () => {
        const frames = collect(mod.defaultInput);
        expect(finalImage(frames, image.length, image[0]?.length ?? 0)).toEqual(
            oracleClahe(image, clipLimit),
        );
    });

    it("keeps every output level in range", () => {
        const output = finalImage(collect(mod.defaultInput), image.length, image[0]?.length ?? 0);
        for (const row of output) {
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThanOrEqual(LEVELS - 1);
            }
        }
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(image.length * (image[0]?.length ?? 0));
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
