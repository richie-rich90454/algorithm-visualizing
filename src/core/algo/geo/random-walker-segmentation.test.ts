/**
 * random-walker-segmentation.test.ts - Random Walker Segmentation.
 *
 * The oracle assembles the harmonic system for the unseeded pixels and solves
 * it exactly with Gaussian elimination, independently of the module's
 * Gauss-Seidel sweeps.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./random-walker-segmentation";

interface Seed {
    x: number;
    y: number;
    label: 0 | 1;
}

interface WalkerInput {
    grid: number[][];
    seeds: Seed[];
    beta: number;
    maxSweeps: number;
}

/** Dense solve of A p = b by Gauss-Jordan elimination. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const m = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = row;
        }
        const swap = m[col]!;
        m[col] = m[pivot]!;
        m[pivot] = swap;
        const pivotValue = m[col]?.[col] ?? 1;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = (m[row]?.[col] ?? 0) / pivotValue;
            if (factor === 0) continue;
            for (let c = col; c <= n; c += 1) {
                m[row]![c] = (m[row]?.[c] ?? 0) - factor * (m[col]?.[c] ?? 0);
            }
        }
    }
    return m.map((row, index) => (row[n] ?? 0) / (row[index] ?? 1));
}

/** Exact harmonic solution on the grid graph. */
function oracle(input: WalkerInput): number[] {
    const { grid, seeds, beta } = input;
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const seedMap = new Map<string, number>();
    for (const seed of seeds) seedMap.set(`${seed.x},${seed.y}`, seed.label);

    const unseeded: Array<[number, number]> = [];
    const indexOf = new Map<string, number>();
    for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
            if (!seedMap.has(`${x},${y}`)) {
                indexOf.set(`${x},${y}`, unseeded.length);
                unseeded.push([x, y]);
            }
        }
    }
    const n = unseeded.length;
    const matrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const rhs: number[] = new Array<number>(n).fill(0);
    const weight = (x: number, y: number, nx: number, ny: number): number => {
        const diff = (grid[y]?.[x] ?? 0) - (grid[ny]?.[nx] ?? 0);
        return Math.exp(-beta * (diff / 255) ** 2);
    };

    unseeded.forEach(([x, y], i) => {
        const neighbors: Array<[number, number]> = [];
        if (x > 0) neighbors.push([x - 1, y]);
        if (x + 1 < cols) neighbors.push([x + 1, y]);
        if (y > 0) neighbors.push([x, y - 1]);
        if (y + 1 < rows) neighbors.push([x, y + 1]);
        for (const [nx, ny] of neighbors) {
            const w = weight(x, y, nx, ny);
            matrix[i]![i] = (matrix[i]?.[i] ?? 0) + w;
            const j = indexOf.get(`${nx},${ny}`);
            if (j === undefined) {
                rhs[i] = (rhs[i] ?? 0) + w * (seedMap.get(`${nx},${ny}`) ?? 0);
            } else {
                matrix[i]![j] = (matrix[i]?.[j] ?? 0) - w;
            }
        }
    });

    const solution = solve(matrix, rhs);
    const out: number[] = new Array<number>(rows * cols).fill(0);
    for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
            const seed = seedMap.get(`${x},${y}`);
            const index = indexOf.get(`${x},${y}`);
            out[y * cols + x] = seed !== undefined ? seed : solution[index ?? 0] ?? 0;
        }
    }
    return out;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThanOrEqual(2);
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? pc.length).toBeLessThan(pc.length);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(fs.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

const DEFAULT_INPUT = mod.defaultInput as WalkerInput;

const CASES: WalkerInput[] = [
    DEFAULT_INPUT,
    {
        grid: [
            [0, 0, 0],
            [0, 255, 0],
            [0, 0, 0],
        ],
        seeds: [
            { x: 0, y: 0, label: 1 },
            { x: 2, y: 2, label: 0 },
        ],
        beta: 30,
        maxSweeps: 200,
    },
    {
        grid: [
            [20, 20, 20, 20],
            [20, 20, 20, 20],
            [200, 200, 200, 200],
            [200, 200, 200, 200],
        ],
        seeds: [
            { x: 0, y: 0, label: 1 },
            { x: 3, y: 3, label: 0 },
            { x: 3, y: 0, label: 1 },
            { x: 0, y: 3, label: 0 },
        ],
        beta: 10,
        maxSweeps: 200,
    },
];

describe("RandomWalkerSegmentation", () => {
    it("matches the exact harmonic solution", () => {
        for (const input of CASES) {
            const fs = frames(input);
            shape(fs);
            const final = fs[fs.length - 1]!;
            const probabilities = final.meta["probabilities"] as number[];
            const expected = oracle(input);
            expect(probabilities.length).toBe(expected.length);
            expected.forEach((value, index) => {
                expect(probabilities[index]).toBeCloseTo(value, 3);
            });
            for (const seed of input.seeds) {
                const cols = input.grid[0]?.length ?? 0;
                expect(probabilities[seed.y * cols + seed.x]).toBe(seed.label);
            }
        }
    });

    it("thresholds at one half and stays inside the unit interval", () => {
        const fs = frames(DEFAULT_INPUT);
        const final = fs[fs.length - 1]!;
        const probabilities = final.meta["probabilities"] as number[];
        const labels = final.meta["labels"] as number[];
        probabilities.forEach((p, index) => {
            expect(p).toBeGreaterThanOrEqual(0);
            expect(p).toBeLessThanOrEqual(1);
            expect(labels[index]).toBe(p > 0.5 ? 1 : 0);
        });
    });

    it("is deterministic and terminates", () => {
        expect(frames(mod.defaultInput)).toEqual(frames(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
