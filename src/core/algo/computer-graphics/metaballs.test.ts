/**
 * metaballs.test.ts - Independent kernel-sum oracle, threshold classification,
 * field monotonicity, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./metaballs";

interface Ball {
    x: number;
    y: number;
    r: number;
}

interface Input {
    width: number;
    height: number;
    balls: Ball[];
    threshold: number;
}

const EPSILON = 0.25;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent evaluation: sum the kernel over balls for each cell center. */
function oracleField({ width, height, balls }: Input): number[][] {
    return Array.from({ length: height }, (_, row) =>
        Array.from({ length: width }, (_, col) => {
            let value = 0;
            for (const ball of balls) {
                const dx = col + 0.5 - ball.x;
                const dy = row + 0.5 - ball.y;
                value += (ball.r * ball.r) / (dx * dx + dy * dy + EPSILON);
            }
            return value;
        }),
    );
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(input.width * input.height);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Metaballs", () => {
    it("matches the independent kernel sum and threshold", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        const last = frames.at(-1)!;
        const expected = oracleField(input);
        const field = last.meta["field"] as number[][];
        let inside = 0;
        expected.forEach((row, r) =>
            row.forEach((value, c) => {
                expect(field[r]![c]).toBeCloseTo(value, 2);
                if (value >= input.threshold) inside += 1;
            }),
        );
        expect(last.meta["insideCount"]).toBe(inside);
        checkFrames(frames, input);
    });

    it("never loses an inside cell as balls are added", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        const fields = frames
            .filter((frame) => Array.isArray(frame.meta["field"]))
            .map((frame) => frame.meta["field"] as number[][]);
        for (let index = 1; index < fields.length; index += 1) {
            const before = fields[index - 1]!;
            const after = fields[index]!;
            before.forEach((row, r) =>
                row.forEach((value, c) => expect(after[r]![c]!).toBeGreaterThanOrEqual(value - 1e-9)),
            );
        }
        expect(input.balls.length).toBeGreaterThan(0);
    });

    it("shrinks the inside set when the threshold rises", () => {
        const input = mod.defaultInput as Input;
        const low = collect({ ...input, threshold: 0.5 }).at(-1)!.meta["insideCount"] as number;
        const high = collect({ ...input, threshold: 2 }).at(-1)!.meta["insideCount"] as number;
        expect(high).toBeLessThanOrEqual(low);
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
