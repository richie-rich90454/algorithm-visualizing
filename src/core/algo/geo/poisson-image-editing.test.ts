/**
 * poisson-image-editing.test.ts – dense linear-solve oracle, boundary
 * preservation, source-equals-target identity, frame shape, termination and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./poisson-image-editing";
import type { VisualFrame } from "@/types";

function at(image: number[][], r: number, c: number): number {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    return image[Math.min(rows - 1, Math.max(0, r))]?.[Math.min(cols - 1, Math.max(0, c))] ?? 0;
}

function solveDense(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] as number]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = row;
        }
        const tmp = a[col] as number[];
        a[col] = a[pivot] as number[];
        a[pivot] = tmp;
        const diagonal = a[col]?.[col] ?? 1;
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / diagonal;
            for (let k = col; k <= n; k += 1) {
                (a[row] as number[])[k] = (a[row]?.[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
            }
        }
    }
    const x = Array.from({ length: n }, () => 0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = a[row]?.[n] ?? 0;
        for (let col = row + 1; col < n; col += 1) sum -= (a[row]?.[col] ?? 0) * (x[col] ?? 0);
        x[row] = sum / (a[row]?.[row] ?? 1);
    }
    return x;
}

function exactSolution(source: number[][], target: number[][], mask: boolean[][]): Map<string, number> {
    const rows = target.length;
    const cols = target[0]?.length ?? 0;
    const inside = (r: number, c: number): boolean =>
        r >= 0 && r < rows && c >= 0 && c < cols && mask[r]?.[c] === true;
    const masked: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) if (inside(r, c)) masked.push([r, c]);
    }
    const index = new Map(masked.map(([r, c], i) => [`${r}-${c}`, i]));
    const n = masked.length;
    const matrix = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    const rhs = Array.from({ length: n }, () => 0);
    const neighbors = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ];
    masked.forEach(([r, c], i) => {
        (matrix[i] as number[])[i] = 4;
        for (const [dr, dc] of neighbors) {
            const nr = r + dr;
            const nc = c + dc;
            if (inside(nr, nc)) {
                (matrix[i] as number[])[index.get(`${nr}-${nc}`) as number] -= 1;
            } else {
                (rhs as number[])[i] += at(target, nr, nc);
            }
            (rhs as number[])[i] += at(source, r, c) - at(source, nr, nc);
        }
    });
    const x = solveDense(matrix, rhs);
    return new Map(masked.map(([r, c], i) => [`${r}-${c}`, x[i] as number]));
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

describe("PoissonImageEditing", () => {
    it("converges to the exact solution of the discrete Poisson system", () => {
        const input = mod.defaultInput as {
            source: number[][];
            target: number[][];
            mask: boolean[][];
        };
        const frames = [...mod.run({ ...input, iterations: 40 })];
        checkFrames(frames);
        const expected = exactSolution(input.source, input.target, input.mask);
        const actual = finalValues(frames);
        for (const [key, value] of expected) {
            const [r, c] = key.split("-").map(Number) as [number, number];
            expect(actual[r]?.[c]).toBeCloseTo(value, 1);
        }
    });

    it("leaves pixels outside the mask at their target values", () => {
        const input = mod.defaultInput as { target: number[][]; mask: boolean[][] };
        const actual = finalValues([...mod.run(mod.defaultInput)]);
        for (let r = 0; r < input.target.length; r += 1) {
            for (let c = 0; c < (input.target[r]?.length ?? 0); c += 1) {
                if (input.mask[r]?.[c] !== true) {
                    expect(actual[r]?.[c]).toBeCloseTo(input.target[r]?.[c] as number, 9);
                }
            }
        }
    });

    it("reproduces the target when source equals target", () => {
        const input = mod.defaultInput as { target: number[][]; mask: boolean[][] };
        const frames = [...mod.run({ source: input.target, target: input.target, mask: input.mask, iterations: 8 })];
        const actual = finalValues(frames);
        for (let r = 0; r < input.target.length; r += 1) {
            for (let c = 0; c < (input.target[r]?.length ?? 0); c += 1) {
                expect(actual[r]?.[c]).toBeCloseTo(input.target[r]?.[c] as number, 9);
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
