/**
 * gray-scott-reaction-diffusion.test.ts – independent one-step Euler oracle,
 * conservation invariants, boundedness, frame shape and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./gray-scott-reaction-diffusion";
import type { VisualFrame } from "@/types";

interface Params {
    size: number;
    steps: number;
    F: number;
    K: number;
    Du: number;
    Dv: number;
    dt: number;
    v0?: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function fieldsOf(frame: VisualFrame, size: number): { u: number[][]; v: number[][] } {
    const u: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    const v: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    for (const entity of frame.entities) {
        const row = Number(entity.metadata["row"]);
        const col = Number(entity.metadata["col"]);
        (u[row] as number[])[col] = Number(entity.metadata["u"]);
        (v[row] as number[])[col] = Number(entity.metadata["v"]);
    }
    return { u, v };
}

function lap(field: number[][], r: number, c: number, size: number): number {
    const at = (rr: number, cc: number): number =>
        field[(rr + size) % size]?.[(cc + size) % size] ?? 0;
    return at(r - 1, c) + at(r + 1, c) + at(r, c - 1) + at(r, c + 1) - 4 * at(r, c);
}

describe("GrayScottReactionDiffusion", () => {
    it("matches an independent explicit Euler step", () => {
        const params = mod.defaultInput as Params;
        const size = params.size;
        const frames = collect(params);
        const initial = fieldsOf(frames[0] as VisualFrame, size);
        const firstSwap = frames.find((frame) => frame.codeLineNumber === 4);
        expect(firstSwap).toBeDefined();
        const actual = fieldsOf(firstSwap as VisualFrame, size);

        for (let r = 0; r < size; r += 1) {
            for (let c = 0; c < size; c += 1) {
                const uu = initial.u[r]?.[c] ?? 0;
                const vv = initial.v[r]?.[c] ?? 0;
                const reaction = uu * vv * vv;
                const du = params.Du * lap(initial.u, r, c, size) - reaction + params.F * (1 - uu);
                const dv =
                    params.Dv * lap(initial.v, r, c, size) + reaction - (params.F + params.K) * vv;
                const expectedU = Math.max(0, Math.min(1, uu + params.dt * du));
                const expectedV = Math.max(0, Math.min(1, vv + params.dt * dv));
                expect(actual.u[r]?.[c]).toBeCloseTo(expectedU, 10);
                expect(actual.v[r]?.[c]).toBeCloseTo(expectedV, 10);
            }
        }
    });

    it("keeps the uniform state u = 1, v = 0 fixed", () => {
        const frames = collect({ size: 6, steps: 3, F: 0.03, K: 0.06, v0: 0 });
        for (const frame of frames) {
            expect(Number(frame.meta["totalU"])).toBeCloseTo(36, 9);
            expect(Number(frame.meta["totalV"])).toBeCloseTo(0, 12);
        }
    });

    it("conserves total u when F = K = 0 and v = 0", () => {
        const frames = collect({ size: 6, steps: 4, F: 0, K: 0, v0: 0 });
        const first = Number(frames[0]?.meta["totalU"]);
        for (const frame of frames) {
            expect(Number(frame.meta["totalU"])).toBeCloseTo(first, 9);
            expect(Number(frame.meta["totalV"])).toBeCloseTo(0, 12);
        }
    });

    it("stays bounded and emits well-formed grid frames with in-range code lines", () => {
        const params = mod.defaultInput as Params;
        const frames = collect(params);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(params.size * params.size);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            for (const entity of frame.entities) {
                const u = Number(entity.metadata["u"]);
                const v = Number(entity.metadata["v"]);
                expect(Number.isFinite(u)).toBe(true);
                expect(Number.isFinite(v)).toBe(true);
                expect(u).toBeGreaterThanOrEqual(0);
                expect(u).toBeLessThanOrEqual(1);
                expect(v).toBeGreaterThanOrEqual(0);
                expect(v).toBeLessThanOrEqual(1);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
