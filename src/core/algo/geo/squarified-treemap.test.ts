/**
 * squarified-treemap.test.ts – Area proportionality, packing validity,
 * aspect-ratio quality, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./squarified-treemap";

const WIDTH = 600;
const HEIGHT = 400;

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 20000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(20000);
    return frames;
}

function finalRects(input: unknown) {
    const frames = framesFor(input);
    const last = frames[frames.length - 1]!;
    return last.entities
        .filter((entity) => entity.id.startsWith("rect-"))
        .map((entity) => ({
            index: entity.metadata.index as number,
            weight: entity.metadata.weight as number,
            x: entity.x,
            y: entity.y,
            w: entity.width,
            h: entity.height,
        }));
}

describe("Squarified Treemap", () => {
    it("gives every item an area proportional to its weight", () => {
        const weights = (mod.defaultInput as { weights: number[] }).weights;
        const total = weights.reduce((sum, value) => sum + value, 0);
        const rects = finalRects(mod.defaultInput);
        expect(rects.length).toBe(weights.length);
        for (const rect of rects) {
            const expected = (rect.weight / total) * WIDTH * HEIGHT;
            expect(Math.abs(rect.w * rect.h - expected) / expected).toBeLessThan(1e-9);
        }
    });

    it("packs disjoint rectangles inside the target", () => {
        const rects = finalRects(mod.defaultInput);
        let total = 0;
        for (const rect of rects) {
            expect(rect.x).toBeGreaterThanOrEqual(-1e-9);
            expect(rect.y).toBeGreaterThanOrEqual(-1e-9);
            expect(rect.x + rect.w).toBeLessThanOrEqual(WIDTH + 1e-9);
            expect(rect.y + rect.h).toBeLessThanOrEqual(HEIGHT + 1e-9);
            total += rect.w * rect.h;
        }
        expect(total).toBeCloseTo(WIDTH * HEIGHT, 6);
        for (let i = 0; i < rects.length; i += 1) {
            for (let j = i + 1; j < rects.length; j += 1) {
                const a = rects[i]!;
                const b = rects[j]!;
                const overlapX = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
                const overlapY = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
                expect(overlapX * overlapY).toBeLessThan(1e-6);
            }
        }
    });

    it("keeps every rectangle reasonably square", () => {
        for (const rect of finalRects(mod.defaultInput)) {
            const aspect = Math.max(rect.w / rect.h, rect.h / rect.w);
            expect(aspect).toBeLessThan(4);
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
            expect(frame.layout).toBe("point");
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
        expect(first.length).toBeLessThan(200);
    });
});
