/**
 * line-integral-convolution.test.ts – independent reference implementation,
 * constant texture, range bounds, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./line-integral-convolution";
import type { VisualFrame } from "@/types";

function reference(
    field: number[][][],
    noise: number[][],
    steps: number,
    sigma: number,
): number[][] {
    const rows = noise.length;
    const cols = noise[0]?.length ?? 0;
    const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
    const vectorAt = (r: number, c: number): [number, number] => {
        const cell = field[clamp(Math.round(r), 0, rows - 1)]?.[clamp(Math.round(c), 0, cols - 1)];
        return [cell?.[0] ?? 0, cell?.[1] ?? 0];
    };
    const walk = (r0: number, c0: number, sign: number): Array<[number, number]> => {
        const out: Array<[number, number]> = [];
        let r = r0;
        let c = c0;
        for (let s = 1; s <= steps; s += 1) {
            const [vr, vc] = vectorAt(r, c);
            const length = Math.hypot(vr, vc);
            if (length < 1e-9) break;
            r += (sign * vr) / length;
            c += (sign * vc) / length;
            if (r < -0.5 || r > rows - 0.5 || c < -0.5 || c > cols - 0.5) break;
            out.push([Math.round(r), Math.round(c)]);
        }
        return out;
    };
    return noise.map((row, r) =>
        row.map((seed, c) => {
            const path = [...walk(r, c, -1), ...walk(r, c, 1)];
            let weightSum = 1;
            let valueSum = seed;
            for (const [pr, pc] of path) {
                const distance = Math.hypot(pr - r, pc - c);
                const weight = Math.exp(-(distance * distance) / (2 * sigma * sigma));
                weightSum += weight;
                valueSum += weight * (noise[pr]?.[pc] ?? 0);
            }
            return valueSum / weightSum;
        }),
    );
}

function finalValues(frames: VisualFrame[]): number[][] {
    const last = frames[frames.length - 1];
    const rows = Number(last?.meta["rows"] ?? 0);
    const cols = Number(last?.meta["cols"] ?? 0);
    const out = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    for (const entity of last?.entities ?? []) {
        out[Number(entity.metadata["row"])]![Number(entity.metadata["col"])] = Number(
            entity.metadata["value"],
        );
    }
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
        mod.pseudocode?.length ?? 0,
    );
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
    });
}

describe("LineIntegralConvolution", () => {
    it("matches an independent reference implementation", () => {
        const input = mod.defaultInput as {
            field: number[][][];
            noise: number[][];
            steps: number;
            sigma: number;
        };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const expected = reference(input.field, input.noise, input.steps, input.sigma);
        const actual = finalValues(frames);
        for (let r = 0; r < expected.length; r += 1) {
            for (let c = 0; c < (expected[r]?.length ?? 0); c += 1) {
                expect(actual[r]?.[c]).toBeCloseTo(expected[r]?.[c] as number, 5);
            }
        }
    });

    it("reproduces a constant texture exactly", () => {
        const noise = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 0.42));
        const field = Array.from({ length: 6 }, () =>
            Array.from({ length: 6 }, () => [1, 0] as number[]),
        );
        const frames = [...mod.run({ noise, field, steps: 4, sigma: 1.5 })];
        for (const row of finalValues(frames)) {
            for (const value of row) expect(value).toBeCloseTo(0.42, 12);
        }
    });

    it("stays inside the noise range", () => {
        const input = mod.defaultInput as { noise: number[][] };
        const flat = input.noise.flat();
        const low = Math.min(...flat);
        const high = Math.max(...flat);
        for (const row of finalValues([...mod.run(mod.defaultInput)])) {
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(low - 1e-12);
                expect(value).toBeLessThanOrEqual(high + 1e-12);
            }
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(finalValues(first)).toEqual(finalValues(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
