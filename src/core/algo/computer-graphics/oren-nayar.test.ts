/**
 * oren-nayar.test.ts - Independent Oren-Nayar oracle, Lambert limit,
 * coefficient monotonicity, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./oren-nayar";
import type { VisualFrame } from "@/types";

interface Input {
    roughness: number;
    albedo: number;
    lightTheta: number;
    lightPhi: number;
    samples: number;
}

const RAD = Math.PI / 180;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent evaluation of the Oren-Nayar formula, in degrees. */
function oracle(input: Input): { A: number; B: number; lambert: number; values: number[] } {
    const s2 = input.roughness * input.roughness;
    const A = 1 - (0.5 * s2) / (s2 + 0.33);
    const B = (0.45 * s2) / (s2 + 0.09);
    const ti = input.lightTheta * RAD;
    const dp = input.lightPhi * RAD;
    const lambert = (input.albedo / Math.PI) * Math.cos(ti);
    const values: number[] = [];
    for (let i = 0; i < input.samples; i += 1) {
        const tr = (i * 80) / Math.max(1, input.samples - 1) * RAD;
        const alpha = Math.max(ti, tr);
        const beta = Math.min(ti, tr);
        const term = A + B * Math.sin(alpha) * Math.tan(beta) * Math.max(0, Math.cos(dp));
        values.push(Math.max(0, lambert * term));
    }
    return { A, B, lambert, values };
}

describe("Oren-Nayar", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent formula on every sample", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(Number(last.meta["A"])).toBeCloseTo(expected.A, 8);
        expect(Number(last.meta["B"])).toBeCloseTo(expected.B, 8);
        expect(Number(last.meta["lambert"])).toBeCloseTo(expected.lambert, 8);
        const values = last.meta["values"] as number[];
        values.forEach((value, index) => expect(value).toBeCloseTo(expected.values[index]!, 8));
    });

    it("reduces exactly to Lambert when the roughness is zero", () => {
        const smooth: Input = { ...input, roughness: 0 };
        const last = collect(smooth).at(-1)!;
        expect(Number(last.meta["A"])).toBe(1);
        expect(Number(last.meta["B"])).toBe(0);
        const lambert = Number(last.meta["lambert"]);
        for (const value of last.meta["values"] as number[]) expect(value).toBeCloseTo(lambert, 10);
    });

    it("keeps A decreasing and B increasing in roughness", () => {
        let previousA = Infinity;
        let previousB = -Infinity;
        for (let step = 0; step <= 10; step += 1) {
            const roughness = step / 10;
            const last = collect({ ...input, roughness }).at(-1)!;
            const A = Number(last.meta["A"]);
            const B = Number(last.meta["B"]);
            expect(A).toBeLessThanOrEqual(previousA + 1e-12);
            expect(B).toBeGreaterThanOrEqual(previousB - 1e-12);
            expect(A).toBeGreaterThanOrEqual(0.5);
            expect(B).toBeLessThan(0.45);
            previousA = A;
            previousB = B;
        }
    });

    it("never emits a negative or non-finite radiance", () => {
        for (const frame of collect()) {
            for (const value of frame.meta["values"] as Array<number | null>) {
                if (value === null) continue;
                expect(Number.isFinite(value)).toBe(true);
                expect(value).toBeGreaterThanOrEqual(0);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.samples);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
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
