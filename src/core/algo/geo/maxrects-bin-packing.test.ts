import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./maxrects-bin-packing";

type Rect = { x: number; y: number; w: number; h: number };
type Placement = Rect & { item: number };

function framesOf(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        covered.add(frame.codeLineNumber!);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
    });
    expect([...covered].sort((a, b) => a - b)).toEqual(module.pseudocode!.map((_, i) => i));
}

function overlap(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.w - 1e-9 && a.x + a.w > b.x + 1e-9 && a.y < b.y + b.h - 1e-9 && a.y + a.h > b.y + 1e-9;
}

function inside(inner: Rect, outer: Rect): boolean {
    return (
        inner.x >= outer.x - 1e-9 &&
        inner.y >= outer.y - 1e-9 &&
        inner.x + inner.w <= outer.x + outer.w + 1e-9 &&
        inner.y + inner.h <= outer.y + outer.h + 1e-9
    );
}

describe("MaxRects Bin Packing", () => {
    it("terminates with well-formed frames covering every pseudocode line", () => {
        checkFrames(framesOf(module.defaultInput));
    });

    it("keeps placements and free rectangles disjoint and inside the bin", () => {
        const { bin, items } = module.defaultInput as { bin: Rect; items: Array<{ w: number; h: number }> };
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const placements = last.meta.placements as Placement[];
        const freeRects = last.meta.freeRects as Rect[];

        for (const p of placements) {
            expect(inside(p, bin)).toBe(true);
            expect(p.w).toBe(items[p.item]!.w);
            expect(p.h).toBe(items[p.item]!.h);
        }
        for (let i = 0; i < placements.length; i += 1) {
            for (let j = i + 1; j < placements.length; j += 1) {
                expect(overlap(placements[i]!, placements[j]!)).toBe(false);
            }
        }
        for (const rect of freeRects) expect(inside(rect, bin)).toBe(true);

        // Free rectangles may overlap each other in MaxRects, so check the union
        // against the complement of the placements on a unit raster instead.
        const occupied: boolean[][] = Array.from({ length: bin.h }, () => Array.from({ length: bin.w }, () => false));
        for (const p of placements) {
            for (let y = p.y; y < p.y + p.h; y += 1) {
                for (let x = p.x; x < p.x + p.w; x += 1) {
                    expect(occupied[y]![x]).toBe(false);
                    occupied[y]![x] = true;
                }
            }
        }
        const freeCovered: boolean[][] = Array.from({ length: bin.h }, () => Array.from({ length: bin.w }, () => false));
        for (const rect of freeRects) {
            for (let y = rect.y; y < rect.y + rect.h; y += 1) {
                for (let x = rect.x; x < rect.x + rect.w; x += 1) freeCovered[y]![x] = true;
            }
        }
        for (let y = 0; y < bin.h; y += 1) {
            for (let x = 0; x < bin.w; x += 1) {
                expect(freeCovered[y]![x]).toBe(!occupied[y]![x]);
            }
        }
    });

    it("accounts for every item and all of the bin area", () => {
        const { bin, items } = module.defaultInput as { bin: Rect; items: Array<{ w: number; h: number }> };
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const placements = last.meta.placements as Placement[];
        const freeRects = last.meta.freeRects as Rect[];
        const unplaced = last.meta.unplaced as number[];

        const seen = [...placements.map((p) => p.item), ...unplaced].sort((a, b) => a - b);
        expect(seen).toEqual(items.map((_, i) => i));

        const placedArea = placements.reduce((sum, p) => sum + p.w * p.h, 0);
        expect(last.meta.placedArea).toBeCloseTo(placedArea, 9);
        expect(last.meta.freeArea).toBeCloseTo(bin.w * bin.h - placedArea, 9);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(framesOf(module.defaultInput))).toBe(
            JSON.stringify(framesOf(module.defaultInput)),
        );
    });
});
