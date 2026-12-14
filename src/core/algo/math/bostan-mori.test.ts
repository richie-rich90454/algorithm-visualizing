/** Naive series-coefficient oracle, known values, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./bostan-mori";
import type { VisualFrame } from "@/types";

function coefficient(p: number[], q: number[], n: number): number {
    const series: number[] = [];
    for (let k = 0; k <= n; k += 1) {
        let value = p[k] ?? 0;
        for (let j = 1; j <= k; j += 1) value -= (q[j] ?? 0) * (series[k - j] as number);
        series[k] = value / (q[0] ?? 1);
    }
    return series[n] as number;
}

function finalMeta(input: unknown): VisualFrame {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1] as VisualFrame;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Bostan-Mori Coefficient", () => {
    it("matches the Fibonacci generating function", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
        expect(finalMeta(mod.defaultInput).meta["value"]).toBe(89);
    });

    const cases: Array<{ p: number[]; q: number[]; n: number }> = [
        { p: [1], q: [1, -1, -1], n: 0 },
        { p: [1], q: [1, -1, -1], n: 20 },
        { p: [1, 2], q: [1, -1], n: 5 },
        { p: [1], q: [1, 0, -1], n: 7 },
        { p: [2, 0, 1], q: [1, -2, 3], n: 6 },
        { p: [1], q: [1], n: 0 },
        { p: [1, 1], q: [1, -2, 1], n: 4 },
        { p: [3, -1, 4, 1], q: [2, 1, -1], n: 9 },
    ];

    for (const { p, q, n } of cases) {
        it(`extracts [x^${n}] of (${p.join(",")})/(${q.join(",")})`, () => {
            const meta = finalMeta({ p, q, n }).meta;
            expect(meta["value"] as number).toBeCloseTo(coefficient(p, q, n), 10);
            expect((meta["numerator"] as number) / (meta["denominator"] as number)).toBeCloseTo(
                coefficient(p, q, n),
                10,
            );
        });
    }

    it("halves the index every round", () => {
        const frames = [...mod.run({ p: [1], q: [1, -1], n: 16 })];
        const indices = frames
            .filter((frame) => frame.codeLineNumber === 7)
            .map((frame) => frame.meta["n"] as number);
        expect(indices).toEqual([8, 4, 2, 1, 0]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
