/**
 * gouraud-shading.test.ts - Independent sub-area barycentric oracle, weight
 * partition of unity, constant-intensity triangle, degenerate triangle, frame
 * shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./gouraud-shading";
import type { VisualFrame } from "@/types";

interface Vertex {
    x: number;
    y: number;
    intensity: number;
}
interface Input {
    size: number;
    vertices: [Vertex, Vertex, Vertex];
}

function cross(ax: number, ay: number, bx: number, by: number): number {
    return ax * by - ay * bx;
}

/** Sub-area barycentrics: wA is the area of (p, B, C) over the whole triangle. */
function oracle({ size, vertices }: Input): Array<Array<number | null>> {
    const [a, b, c] = vertices;
    const whole = cross(b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y);
    const out: Array<Array<number | null>> = Array.from({ length: size }, () => new Array<number | null>(size).fill(null));
    if (Math.abs(whole) < 1e-12) {
        return out;
    }
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const px = col + 0.5;
            const py = row + 0.5;
            const wA = cross(b.x - px, b.y - py, c.x - px, c.y - py) / whole;
            const wB = cross(c.x - px, c.y - py, a.x - px, a.y - py) / whole;
            const wC = cross(a.x - px, a.y - py, b.x - px, b.y - py) / whole;
            if (wA < -1e-9 || wB < -1e-9 || wC < -1e-9) {
                continue;
            }
            out[row]![col] = wA * a.intensity + wB * b.intensity + wC * c.intensity;
        }
    }
    return out;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Gouraud shading", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent sub-area barycentric oracle", () => {
        const expected = oracle(input);
        const image = collect(input).at(-1)!.meta["framebuffer"] as Array<Array<number | null>>;
        for (let row = 0; row < input.size; row += 1) {
            for (let col = 0; col < input.size; col += 1) {
                const want = expected[row]![col];
                const got = image[row]![col];
                if (want === null) {
                    expect(got).toBeNull();
                } else {
                    expect(got).toBeCloseTo(want, 5);
                }
            }
        }
    });

    it("uses barycentric weights that are nonnegative and sum to one", () => {
        const weightFrames = collect(input).filter((frame) => Array.isArray(frame.meta["weights"]));
        expect(weightFrames.length).toBeGreaterThan(0);
        for (const frame of weightFrames) {
            for (const weights of frame.meta["weights"] as number[][]) {
                expect(weights).toHaveLength(3);
                expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 6);
                for (const weight of weights) {
                    expect(weight).toBeGreaterThanOrEqual(-1e-9);
                }
            }
        }
    });

    it("shades a constant-intensity triangle to that constant", () => {
        const flat: Input = {
            size: 8,
            vertices: [
                { x: 0.5, y: 0.5, intensity: 0.42 },
                { x: 7.5, y: 1, intensity: 0.42 },
                { x: 3, y: 7.5, intensity: 0.42 },
            ],
        };
        const image = collect(flat).at(-1)!.meta["framebuffer"] as Array<Array<number | null>>;
        let shaded = 0;
        for (const row of image) {
            for (const value of row) {
                if (value !== null) {
                    expect(value).toBeCloseTo(0.42, 9);
                    shaded += 1;
                }
            }
        }
        expect(shaded).toBeGreaterThan(0);
    });

    it("shades nothing for a degenerate triangle", () => {
        const degenerate: Input = {
            size: 6,
            vertices: [
                { x: 1, y: 1, intensity: 0 },
                { x: 3, y: 3, intensity: 0.5 },
                { x: 5, y: 5, intensity: 1 },
            ],
        };
        const last = collect(degenerate).at(-1)!;
        expect(last.meta["shaded"]).toBe(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.size * input.size);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
