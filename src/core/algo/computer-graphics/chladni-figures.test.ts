/**
 * chladni-figures.test.ts - Independent mode-shape oracle, nodal count,
 * symmetry, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./chladni-figures";

interface Input {
    resolution: number;
    modes: Array<[number, number]>;
    tolerance: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: evaluate the square-plate mode shape directly. */
function oracle(resolution: number, [m, n]: [number, number]): number[][] {
    return Array.from({ length: resolution }, (_, row) =>
        Array.from({ length: resolution }, (_, col) => {
            const x = (col + 0.5) / resolution;
            const y = (row + 0.5) / resolution;
            return (
                Math.sin(m * Math.PI * x) * Math.sin(n * Math.PI * y) +
                Math.sin(n * Math.PI * x) * Math.sin(m * Math.PI * y)
            );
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
        expect(frame.entities.length).toBe(input.resolution * input.resolution);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Chladni Figures", () => {
    it("matches the independent mode-shape oracle for every swept mode", () => {
        const input = mod.defaultInput as Input;
        const frames = collect(input);
        const evaluated = frames.filter((frame) => frame.codeLineNumber === 2);
        expect(evaluated.length).toBe(input.modes.length);
        evaluated.forEach((frame, index) => {
            const [m, n] = frame.meta["mode"] as [number, number];
            expect([m, n]).toEqual(input.modes[index]);
            const expected = oracle(input.resolution, [m, n]);
            const field = frame.meta["field"] as number[][];
            expected.forEach((row, r) =>
                row.forEach((value, c) => expect(field[r]![c]).toBeCloseTo(value, 3)),
            );
        });
    });

    it("classifies exactly the cells below the tolerance as nodal", () => {
        const input = mod.defaultInput as Input;
        const frames = collect(input);
        const classified = frames.filter((frame) => frame.codeLineNumber === 3);
        classified.forEach((frame) => {
            const field = frame.meta["field"] as number[][];
            let count = 0;
            for (const row of field) for (const value of row) if (Math.abs(value) < input.tolerance) count += 1;
            expect(frame.meta["nodalCount"]).toBe(count);
        });
    });

    it("is symmetric under swapping m and n", () => {
        const input = mod.defaultInput as Input;
        const a = collect({ ...input, modes: [[2, 5]] }).filter((f) => f.codeLineNumber === 2).at(-1)!;
        const b = collect({ ...input, modes: [[5, 2]] }).filter((f) => f.codeLineNumber === 2).at(-1)!;
        expect(a.meta["field"]).toEqual(b.meta["field"]);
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
