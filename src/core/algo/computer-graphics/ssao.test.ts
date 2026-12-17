/**
 * ssao.test.ts - Independent per-pixel occlusion oracle, flat-field and
 * crease behavior, range bound, frame shape, line coverage, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ssao";
import type { VisualFrame } from "@/types";

type Vec3 = [number, number, number];

interface Input {
    depth: number[][];
    samples: number;
    radius: number;
    bias: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function subtract(a: Vec3, b: Vec3): Vec3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: Vec3): Vec3 {
    const length = Math.hypot(v[0], v[1], v[2]);
    return length > 1e-12 ? [v[0] / length, v[1] / length, v[2] / length] : [0, 0, 1];
}

/** Independent SSAO straight from the depth buffer and the reported kernel. */
function oracle(input: Input, kernel: Vec3[]): number[][] {
    const { depth, radius, bias } = input;
    const rows = depth.length;
    const cols = depth[0]!.length;
    const cx = (cols - 1) / 2;
    const cy = (rows - 1) / 2;
    const at = (r: number, c: number): Vec3 => [c - cx, cy - r, -(depth[r]?.[c] ?? 1)];
    const normal = (r: number, c: number): Vec3 => {
        const tc = subtract(at(r, Math.min(cols - 1, c + 1)), at(r, Math.max(0, c - 1)));
        const tr = subtract(at(Math.min(rows - 1, r + 1), c), at(Math.max(0, r - 1), c));
        let n = normalize(cross(tr, tc));
        if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
        return n;
    };
    return depth.map((row, r) =>
        row.map((_value, c) => {
            const p = at(r, c);
            const n = normal(r, c);
            let t = cross([0, 1, 0], n);
            if (Math.hypot(t[0], t[1], t[2]) < 1e-9) t = [1, 0, 0];
            const tangent = normalize(t);
            const bitangent = normalize(cross(n, tangent));
            let occluded = 0;
            let valid = 0;
            for (const sample of kernel) {
                const world: Vec3 = [
                    p[0] +
                        radius *
                            (tangent[0] * sample[0] + bitangent[0] * sample[1] + n[0] * sample[2]),
                    p[1] +
                        radius *
                            (tangent[1] * sample[0] + bitangent[1] * sample[1] + n[1] * sample[2]),
                    p[2] +
                        radius *
                            (tangent[2] * sample[0] + bitangent[2] * sample[1] + n[2] * sample[2]),
                ];
                const px = Math.round(cx + world[0]);
                const py = Math.round(cy - world[1]);
                if (px < 0 || px >= cols || py < 0 || py >= rows) continue;
                valid += 1;
                if (-world[2] > (depth[py]?.[px] ?? 0) + bias) occluded += 1;
            }
            return valid > 0 ? 1 - occluded / valid : 1;
        }),
    );
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
}

describe("Screen-Space Ambient Occlusion", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent per-pixel occlusion oracle", () => {
        const frames = collect();
        const last = frames.at(-1)!;
        const kernel = last.meta["kernel"] as Vec3[];
        const expected = oracle(input, kernel);
        const aoMap = last.meta["aoMap"] as number[][];
        expected.forEach((row, r) =>
            row.forEach((value, c) => expect(aoMap[r]![c]).toBeCloseTo(value, 5)),
        );
    });

    it("never occludes a flat field", () => {
        const flat = Array.from({ length: 5 }, () => new Array<number>(5).fill(4));
        const last = collect({ depth: flat, samples: 6, radius: 2.5, bias: 0.05 }).at(-1)!;
        const aoMap = last.meta["aoMap"] as number[][];
        for (const row of aoMap) for (const value of row) expect(value).toBeCloseTo(1, 9);
    });

    it("darkens the rim of a pit", () => {
        const pit = Array.from({ length: 6 }, (_row, r) =>
            Array.from({ length: 6 }, (_cell, c) => (r >= 2 && r <= 4 && c >= 2 && c <= 4 ? 7 : 5)),
        );
        const last = collect({ depth: pit, samples: 6, radius: 2.5, bias: 0.05 }).at(-1)!;
        const aoMap = last.meta["aoMap"] as number[][];
        const values = aoMap.flat();
        expect(Math.min(...values)).toBeLessThan(0.95);
        expect(Math.max(...values)).toBeCloseTo(1, 9);
        for (const value of values) {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), input.depth.length, input.depth[0]!.length);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
