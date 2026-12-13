/** Gaussian-elimination oracle, frame shape, termination, and determinism for Wiedemann. */
import { describe, expect, it } from "vitest";
import mod from "./wiedemann-algorithm";
import type { VisualFrame } from "@/types";

function modP(value: number, p: number): number {
    const r = value % p;
    return r < 0 ? r + p : r;
}

function inverse(value: number, p: number): number {
    for (let i = 1; i < p; i += 1) {
        if ((value * i) % p === 1) return i;
    }
    throw new Error("not invertible");
}

/** Independent dense solve by Gauss-Jordan elimination over GF(p). */
function oracle(matrix: number[][], b: number[], p: number): number[] {
    const n = matrix.length;
    const augmented = matrix.map((row, i) => [...row.map((value) => modP(value, p)), modP(b[i] ?? 0, p)]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        while (pivot < n && (augmented[pivot]?.[col] ?? 0) === 0) pivot += 1;
        if (pivot === n) throw new Error("singular");
        [augmented[col], augmented[pivot]] = [augmented[pivot]!, augmented[col]!];
        const scale = inverse(augmented[col]?.[col] ?? 0, p);
        augmented[col] = augmented[col]!.map((value) => modP(value * scale, p));
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = augmented[row]?.[col] ?? 0;
            if (factor === 0) continue;
            augmented[row] = augmented[row]!.map((value, j) => modP(value - factor * (augmented[col]?.[j] ?? 0), p));
        }
    }
    return augmented.map((row) => row[n] ?? 0);
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Wiedemann's Linear Solver", () => {
    const cases: Array<{ matrix: number[][]; b: number[]; p: number }> = [
        { matrix: [[2, 1, 0], [1, 3, 1], [0, 1, 2]], b: [1, 2, 3], p: 101 },
        { matrix: [[1, 2], [3, 4]], b: [5, 6], p: 97 },
        { matrix: [[4, 1, 2], [0, 3, 1], [2, 0, 5]], b: [7, 8, 9], p: 103 },
    ];

    for (const { matrix, b, p } of cases) {
        it(`solves the ${matrix.length}x${matrix.length} system over GF(${p})`, () => {
            const list = frames({ matrix, b, p });
            const isDefault = matrix.length === 3 && p === 101 && b.join(",") === "1,2,3";
            checkShape(list, isDefault);
            const final = list[list.length - 1]?.meta;
            expect(final?.["verified"]).toBe(true);
            expect(final?.["x"]).toEqual(oracle(matrix, b, p));
        });
    }

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
