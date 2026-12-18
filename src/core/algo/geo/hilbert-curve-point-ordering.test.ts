/**
 * hilbert-curve-point-ordering.test.ts – Minimum viable test for Hilbert Curve Point Ordering.
 */
import { describe, expect, it } from "vitest";
import mod from "./hilbert-curve-point-ordering";

/** Independent oracle: generate the curve index -> cell map by inverse recursion. */
function referenceOrder(points: Array<[number, number]>, order: number): number[] {
    const n = 1 << order;
    const rot = (size: number, x: number, y: number, rx: number, ry: number): [number, number] => {
        if (ry === 0) {
            if (rx === 1) {
                x = size - 1 - x;
                y = size - 1 - y;
            }
            [x, y] = [y, x];
        }
        return [x, y];
    };
    const indexOfCell = new Map<string, number>();
    for (let d = 0; d < n * n; d += 1) {
        let x = 0;
        let y = 0;
        let t = d;
        for (let s = 1; s < n; s *= 2) {
            const rx = 1 & (t >> 1);
            const ry = 1 & (t ^ rx);
            [x, y] = rot(s, x, y, rx, ry);
            x += s * rx;
            y += s * ry;
            t = Math.floor(t / 4);
        }
        indexOfCell.set(`${x},${y}`, d);
    }
    const cellIndex = points.map((p) => {
        const cx = Math.min(n - 1, Math.floor(p[0] * n));
        const cy = Math.min(n - 1, Math.floor(p[1] * n));
        return indexOfCell.get(`${cx},${cy}`) ?? -1;
    });
    return points.map((_, i) => i).sort((a, b) => cellIndex[a]! - cellIndex[b]!);
}

describe("HilbertOrdering", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches an independent inverse-recursion Hilbert ordering", () => {
        const input = mod.defaultInput as { points: Array<[number, number]>; order: number };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!;
        expect(final.meta.order).toEqual(referenceOrder(input.points, input.order));
    });
});
