/**
 * kernel-of-polygon.test.ts – Minimum viable test.
 */
import { describe, expect, it } from "vitest";
import kernel from "./kernel-of-polygon";

describe("KernelOfPolygon", () => {
    it("yields at least one frame", () => {
        const generator = kernel.run(kernel.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = kernel.run(kernel.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("returns the whole polygon as the kernel when it is convex", () => {
        const frames = [...kernel.run(kernel.defaultInput)];
        const final = frames[frames.length - 1]!;
        const vertices = (final.meta.kernel as string[]).map(
            (s) => s.split(",").map(Number) as [number, number],
        );
        // Shoelace area of the 4-by-3 square.
        let sum = 0;
        for (let i = 0; i < vertices.length; i += 1) {
            const a = vertices[i]!;
            const b = vertices[(i + 1) % vertices.length]!;
            sum += a[0] * b[1] - b[0] * a[1];
        }
        expect(Math.abs(sum) / 2).toBeCloseTo(12, 9);
    });
});
