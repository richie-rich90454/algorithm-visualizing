/** midpoint-ellipse-rasterization.test.ts - Implicit-equation oracle, symmetry, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./midpoint-ellipse-rasterization";

type Pt = [number, number];

function framesFor(input: unknown) {
    const generator = mod.run(input);
    const frames = [];
    for (let guard = 0; guard < 2000; guard += 1) {
        const result = generator.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(2000);
    return frames;
}

function pointsOf(input: unknown): Pt[] {
    const frames = framesFor(input);
    const flat = frames[frames.length - 1]!.meta.points as number[];
    const points: Pt[] = [];
    for (let i = 0; i < flat.length; i += 2) points.push([flat[i]!, flat[i + 1]!]);
    return points;
}

describe("Midpoint Ellipse Rasterization", () => {
    it("places every pixel within half a pixel of the true ellipse", () => {
        const rx = 8;
        const ry = 5;
        const points = pointsOf({ cx: 0, cy: 0, rx, ry });
        expect(points.length).toBeGreaterThan(0);
        for (const [x, y] of points) {
            const implicit = (x * x) / (rx * rx) + (y * y) / (ry * ry);
            expect(Math.abs(implicit - 1)).toBeLessThan(0.5);
        }
        // For every column there is a boundary pixel close to the exact height.
        for (let x = 0; x <= rx; x += 1) {
            const exact = ry * Math.sqrt(Math.max(0, 1 - (x * x) / (rx * rx)));
            const closest = Math.min(...points.filter(([px]) => px === x).map(([, py]) => Math.abs(py - exact)));
            expect(closest).toBeLessThanOrEqual(1.5);
        }
    });

    it("mirrors every first-quadrant decision into all four quadrants", () => {
        const points = pointsOf({ cx: 2, cy: -3, rx: 6, ry: 4 });
        const keys = new Set(points.map(([x, y]) => `${x},${y}`));
        for (const [x, y] of points) {
            const dx = x - 2;
            const dy = y + 3;
            expect(keys.has(`${2 + dx},${-3 + dy}`)).toBe(true);
            expect(keys.has(`${2 - dx},${-3 + dy}`)).toBe(true);
            expect(keys.has(`${2 + dx},${-3 - dy}`)).toBe(true);
            expect(keys.has(`${2 - dx},${-3 - dy}`)).toBe(true);
        }
    });

    it("is deterministic for the same input", () => {
        const first = framesFor(mod.defaultInput).map((frame) => frame.description);
        const second = framesFor(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("emits well-formed frames, references valid pseudocode, and terminates", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            for (const entity of frame.entities) {
                expect(entity.id.length).toBeGreaterThan(0);
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });
});
