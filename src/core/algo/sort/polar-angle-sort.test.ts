/** polar-angle-sort.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./polar-angle-sort";

interface Point {
    x: number;
    y: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: atan2 angle, then distance for (numerically) collinear points. */
function oracle(points: Point[]): Point[] {
    const angle = (p: Point): number => {
        const a = Math.atan2(p.y, p.x);
        return a < 0 ? a + 2 * Math.PI : a;
    };
    return [...points].sort((a, b) => {
        const delta = angle(a) - angle(b);
        if (Math.abs(delta) > 1e-12) return delta;
        return a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y);
    });
}

function finalPoints(frames: ReturnType<typeof collect>): Point[] {
    return frames[frames.length - 1]!.entities.map((e) => e.value as Point);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("PolarAngleSort", () => {
    it("orders random point sets like the atan2 oracle", () => {
        const rnd = seeded(5501);
        for (let t = 0; t < 100; t += 1) {
            const n = Math.floor(rnd() * 10);
            const input = Array.from({ length: n }, () => [
                Math.floor(rnd() * 11) - 5,
                Math.floor(rnd() * 11) - 5,
            ]);
            expect(finalPoints(collect(input))).toEqual(
                oracle(input.map(([x, y]) => ({ x: x as number, y: y as number }))),
            );
        }
    });

    it("handles empty input and keeps the origin first", () => {
        expect(finalPoints(collect([]))).toEqual([]);
        const result = finalPoints(
            collect([
                [0, 0],
                [1, 0],
                [0, 1],
            ]),
        );
        expect(result[0]).toEqual({ x: 0, y: 0 });
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBeGreaterThan(0);
            for (const e of f.entities) {
                expect(e.type).toBe("bar");
                expect(e.id).toMatch(/^bar-/);
                expect(typeof e.value).toBe("object");
            }
        });
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                labels: f.entities.map((e) => e.label),
                states: f.entities.map((e) => e.state),
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
