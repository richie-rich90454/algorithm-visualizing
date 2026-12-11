/**
 * z-buffer-rasterization.test.ts – Independent edge-function oracle, frame
 * shape, line coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./z-buffer-rasterization";

type Vec3 = [number, number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function edge(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
    return (px - ax) * (by - ay) - (py - ay) * (bx - ax);
}

/**
 * Independent rasterizer: point-in-triangle by consistent edge-function
 * signs, depth by absolute-area barycentric weights.
 */
function oracle(triangles: Vec3[][], rows: number, cols: number): number[][] {
    const owner = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    const best = Array.from({ length: rows }, () => new Array<number>(cols).fill(Infinity));
    triangles.forEach((tri, index) => {
        if (tri.length !== 3) return;
        const [a, b, c] = tri as [Vec3, Vec3, Vec3];
        const area = edge(a[0], a[1], b[0], b[1], c[0], c[1]);
        if (Math.abs(area) < 1e-12) return;
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const px = col + 0.5;
                const py = row + 0.5;
                const e0 = edge(b[0], b[1], c[0], c[1], px, py);
                const e1 = edge(c[0], c[1], a[0], a[1], px, py);
                const e2 = edge(a[0], a[1], b[0], b[1], px, py);
                const eps = 1e-9;
                const inside =
                    (e0 >= -eps && e1 >= -eps && e2 >= -eps) || (e0 <= eps && e1 <= eps && e2 <= eps);
                if (!inside) continue;
                const scale = Math.abs(area);
                const z = (Math.abs(e0) * a[2] + Math.abs(e1) * b[2] + Math.abs(e2) * c[2]) / scale;
                if (z < (best[row]?.[col] ?? Infinity) - 1e-9) {
                    best[row]![col] = z;
                    owner[row]![col] = index;
                }
            }
        }
    });
    return owner;
}

function finalOwner(frames: ReturnType<typeof collect>): number[][] {
    const last = frames[frames.length - 1]!;
    return last.meta["owner"] as number[][];
}

describe("ZBufferRasterization", () => {
    it("matches the edge-function oracle", () => {
        const cases: Array<{ triangles: Vec3[][]; width: number; height: number }> = [
            {
                triangles: [
                    [[1, 1, 0.9], [7, 1, 0.7], [4, 5, 0.6]],
                    [[1, 4, 0.4], [7, 4, 0.5], [4, 1, 0.3]],
                    [[2, 3, 0.2], [6, 3, 0.15], [4, 1, 0.1]],
                ],
                width: 8,
                height: 6,
            },
            {
                triangles: [
                    [[0, 0, 0.5], [4, 0, 0.5], [0, 4, 0.5]],
                    [[0, 0, 0.2], [4, 0, 0.2], [0, 4, 0.2]],
                ],
                width: 5,
                height: 5,
            },
            { triangles: [[[1, 1, 0.1], [5, 1, 0.1], [3, 4, 0.1]]], width: 6, height: 5 },
            { triangles: [[[1, 1, 0.1], [1, 1, 0.1], [1, 1, 0.1]]], width: 4, height: 4 },
        ];
        for (const { triangles, width, height } of cases) {
            const frames = collect({ triangles, width, height });
            expect(finalOwner(frames)).toEqual(oracle(triangles, height, width));
        }
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(8 * 6);
            expect(frame.edges).toHaveLength(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (let index = 0; index < frame.entities.length; index += 1) {
                const entity = frame.entities[index]!;
                expect(entity.type).toBe("cell");
                expect(entity.metadata["row"]).toBe(Math.floor(index / 8));
                expect(entity.metadata["col"]).toBe(index % 8);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(second);
    });
});
