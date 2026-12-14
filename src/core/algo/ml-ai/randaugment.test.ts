/**
 * randaugment.test.ts - Independent LCG and transform oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./randaugment";
import type { VisualFrame } from "@/types";

interface Input {
    image: number[][];
    numOps: number;
    magnitude: number;
    seed: number;
}

const OPERATIONS = ["rotate", "brightness", "contrast", "shift"];

function clip(value: number): number {
    return Math.round(Math.min(9, Math.max(0, value)) * 10) / 10;
}

function transform(grid: number[][], operation: string, magnitude: number): number[][] {
    const height = grid.length;
    const width = grid[0]?.length ?? 0;
    if (operation === "rotate") {
        const out: number[][] = [];
        for (let row = 0; row < width; row += 1) {
            out[row] = [];
            for (let col = 0; col < height; col += 1) {
                out[row]![col] = grid[height - 1 - col]?.[row] ?? 0;
            }
        }
        return out;
    }
    if (operation === "shift") {
        const offset = ((magnitude % height) + height) % height;
        return grid.map((_, row) => [...(grid[(row - offset + height) % height] ?? [])]);
    }
    if (operation === "brightness") {
        return grid.map((row) => row.map((value) => value + magnitude));
    }
    return grid.map((row) => row.map((value) => 4.5 + (value - 4.5) * (1 + 0.2 * magnitude)));
}

/** Replay the seeded policy independently of the module. */
function oracle(input: Input): number[][] {
    let state = input.seed >>> 0;
    const random = () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state;
    };
    let grid = input.image.map((row) => [...row]);
    for (let index = 0; index < input.numOps; index += 1) {
        const operation = OPERATIONS[random() % OPERATIONS.length] ?? "rotate";
        grid = transform(grid, operation, input.magnitude).map((row) => row.map(clip));
    }
    return grid;
}

function checkFrames(frames: VisualFrame[], cells: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(cells);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

describe("RandAugment", () => {
    it("matches an independent seeded policy oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.image.length * (input.image[0]?.length ?? 0));
        const expected = oracle(input);
        const actual = frames[frames.length - 1]?.meta["image"] as number[][];
        expect(actual).toEqual(expected);
    });

    it("stays inside the valid intensity range", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta["image"] as number[][];
        final.flat().forEach((value) => {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(9);
        });
    });

    it("applies exactly the requested number of transforms", () => {
        const frames = [...mod.run({ ...(mod.defaultInput as Input), numOps: 3 })];
        const history = frames[frames.length - 1]?.meta["history"] as string[];
        expect(history.length).toBe(3);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
