/**
 * cyclic-cellular-automaton.test.ts - Independent synchronous-grid oracle,
 * phase-range check, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cyclic-cellular-automaton";

interface Input {
    rows: number;
    cols: number;
    states: number;
    steps: number;
    seed: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: 2D phase array, explicit neighbor loops, LCG seed. */
function oracle({ rows, cols, states, steps, seed }: Input): number[][] {
    let lcg = seed >>> 0;
    const next = (): number => {
        lcg = (Math.imul(1664525, lcg) + 1013904223) >>> 0;
        return lcg;
    };
    let grid = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => next() % states),
    );
    for (let s = 0; s < steps; s += 1) {
        const nextGrid = grid.map((row) => row.slice());
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const phase = grid[r]![c]!;
                const target = (phase + 1) % states;
                let sees = false;
                for (let dr = -1; dr <= 1; dr += 1) {
                    for (let dc = -1; dc <= 1; dc += 1) {
                        if (dr === 0 && dc === 0) continue;
                        if (grid[(r + dr + rows) % rows]![(c + dc + cols) % cols] === target)
                            sees = true;
                    }
                }
                if (sees) nextGrid[r]![c] = target;
            }
        }
        grid = nextGrid;
    }
    return grid;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(input.rows * input.cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
        for (const entity of frame.entities) {
            const phase = Number(entity.metadata["phase"]);
            expect(phase).toBeGreaterThanOrEqual(0);
            expect(phase).toBeLessThan(input.states);
        }
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Cyclic Cellular Automaton", () => {
    it("matches the independent synchronous-grid oracle", () => {
        for (const input of [
            mod.defaultInput as Input,
            { rows: 6, cols: 7, states: 4, steps: 12, seed: 7 },
        ]) {
            const frames = collect(input);
            const final = frames.at(-1)!;
            const expected = oracle(input);
            const flat = final.meta["grid"] as number[];
            expect(flat).toEqual(expected.flat());
            checkFrames(frames, input);
        }
    });

    it("only ever advances a phase by one modulo N", () => {
        const input = mod.defaultInput as Input;
        const frames = collect(input).filter((frame) => Array.isArray(frame.meta["grid"]));
        for (let i = 1; i < frames.length; i += 1) {
            const before = frames[i - 1]!.meta["grid"] as number[];
            const after = frames[i]!.meta["grid"] as number[];
            before.forEach((phase, index) => {
                const delta =
                    (((after[index]! - phase) % input.states) + input.states) % input.states;
                expect(delta === 0 || delta === 1).toBe(true);
            });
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
