/**
 * tsdf-fusion.test.ts - Independent per-frame projection and running-average
 * oracle, surface-depth check, weight accounting, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tsdf-fusion";

interface Input {
    depthFrames: number[][];
    tau: number;
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

describe("TSDF fusion", () => {
    it("matches the independent running-average oracle voxel by voxel", () => {
        const frames = collect();
        const last = frames.at(-1)!;
        const rows = last.meta["rows"] as number;
        const cols = last.meta["cols"] as number;
        const focal = last.meta["focal"] as number;
        const principal = last.meta["principal"] as number;
        const imageWidth = last.meta["imageWidth"] as number;
        const tau = last.meta["tau"] as number;
        const tsdf = last.meta["tsdf"] as number[][];
        const weights = last.meta["weights"] as number[][];

        const expectedTsdf = new Array<number>(rows * cols).fill(0);
        const expectedWeight = new Array<number>(rows * cols).fill(0);

        for (const depth of input.depthFrames) {
            for (let row = 0; row < rows; row += 1) {
                const z = 0.6 + row * 0.1;
                for (let col = 0; col < cols; col += 1) {
                    const x = (col - (cols - 1) / 2) * 0.1;
                    const u = Math.round((focal * x) / z + principal);
                    if (u < 0 || u >= imageWidth) continue;
                    const sdf = depth[u]! - z;
                    if (sdf < -tau) continue;
                    const truncated = Math.max(-1, Math.min(1, sdf / tau));
                    const index = row * cols + col;
                    expectedTsdf[index] = (expectedTsdf[index]! * expectedWeight[index]! + truncated) / (expectedWeight[index]! + 1);
                    expectedWeight[index] = expectedWeight[index]! + 1;
                }
            }
        }

        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                expect(tsdf[row]![col]!).toBeCloseTo(expectedTsdf[row * cols + col]!, 10);
                expect(weights[row]![col]!).toBe(expectedWeight[row * cols + col]!);
            }
        }
    });

    it("places the fused surface at the average of the two measured planes", () => {
        const surface = collect().at(-1)!.meta["surface"] as number[];
        const visible = surface.filter((value) => value >= 0);
        expect(visible.length).toBeGreaterThan(0);
        for (const value of visible) expect(Math.abs(value - 1.1)).toBeLessThan(0.05);
    });

    it("never weights an unobserved voxel", () => {
        const weights = collect().at(-1)!.meta["weights"] as number[][];
        for (const row of weights) for (const weight of row) expect(weight).toBeLessThanOrEqual(input.depthFrames.length);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        const last = frames.at(-1)!;
        const rows = last.meta["rows"] as number;
        const cols = last.meta["cols"] as number;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(rows * cols);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_line, index) => index));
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
