/**
 * clifford-attractor.test.ts - Independent recurrence oracle, bounding box,
 * point count, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./clifford-attractor";

interface Input {
    a: number;
    b: number;
    c: number;
    d: number;
    iterations: number;
    batches: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: plain loop over the two recurrences. */
function oracle({ a, b, c, d, iterations }: Input): {
    last: [number, number];
    bounds: [number, number, number, number];
} {
    let x = 1;
    let y = 1;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < iterations; i += 1) {
        const nx = Math.sin(a * y) + c * Math.cos(a * x);
        const ny = Math.sin(b * x) + d * Math.cos(b * y);
        x = nx;
        y = ny;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
    }
    const r = (v: number): number => Number(v.toFixed(4));
    return { last: [r(x), r(y)], bounds: [r(minX), r(maxX), r(minY), r(maxY)] };
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
    expect(frames.at(-1)!.entities.length).toBe(input.iterations);
}

describe("Clifford Strange Attractor", () => {
    it("matches the independent recurrence oracle", () => {
        for (const input of [mod.defaultInput as Input, { a: -1.7, b: 1.3, c: -0.1, d: -1.2, iterations: 800, batches: 16 }]) {
            const frames = collect(input);
            const last = frames.at(-1)!;
            const expected = oracle(input);
            const point = last.meta["lastPoint"] as [number, number];
            expect(point[0]).toBeCloseTo(expected.last[0], 4);
            expect(point[1]).toBeCloseTo(expected.last[1], 4);
            const bounds = last.meta["bounds"] as number[];
            expected.bounds.forEach((value, index) => expect(bounds[index]).toBeCloseTo(value, 4));
            checkFrames(frames, input);
        }
    });

    it("stays inside the analytic box |x| ≤ 1+|c| and |y| ≤ 1+|d|", () => {
        const input = mod.defaultInput as Input;
        const last = collect(input).at(-1)!;
        for (const entity of last.entities) {
            const [x, y] = entity.value as [number, number];
            expect(Math.abs(x)).toBeLessThanOrEqual(1 + Math.abs(input.c) + 1e-3);
            expect(Math.abs(y)).toBeLessThanOrEqual(1 + Math.abs(input.d) + 1e-3);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), mod.defaultInput as Input);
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
