/**
 * newton-fractal.test.ts - Independent Newton iteration as the oracle, plus
 * frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./newton-fractal";

type Complex = [number, number];

const ROOTS: Complex[] = [
    [1, 0],
    [-0.5, Math.sqrt(3) / 2],
    [-0.5, -Math.sqrt(3) / 2],
];

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function oracleCell(x: number, y: number, maxIterations: number): { root: number; converged: boolean } {
    let z: Complex = [x, y];
    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
        const square: Complex = [z[0] * z[0] - z[1] * z[1], 2 * z[0] * z[1]];
        const cube: Complex = [
            square[0] * z[0] - square[1] * z[1],
            square[0] * z[1] + square[1] * z[0],
        ];
        const p: Complex = [cube[0] - 1, cube[1]];
        const derivative: Complex = [3 * square[0], 3 * square[1]];
        const denominator = derivative[0] * derivative[0] + derivative[1] * derivative[1];
        const delta: Complex =
            denominator === 0
                ? [0, 0]
                : [
                      (p[0] * derivative[0] + p[1] * derivative[1]) / denominator,
                      (p[1] * derivative[0] - p[0] * derivative[1]) / denominator,
                  ];
        z = [z[0] - delta[0], z[1] - delta[1]];
        let root = 0;
        let distance = Number.POSITIVE_INFINITY;
        ROOTS.forEach((candidate, index) => {
            const d = Math.hypot(z[0] - candidate[0], z[1] - candidate[1]);
            if (d < distance) {
                distance = d;
                root = index;
            }
        });
        if (distance < 1e-6) return { root, converged: true };
    }
    return { root: -1, converged: false };
}

describe("Newton Fractal", () => {
    it("matches an independent Newton iteration for every cell", () => {
        const settings = { rows: 9, cols: 9, extent: 1.5, maxIterations: 20 };
        const last = frames(settings).at(-1);
        for (const entity of last?.entities ?? []) {
            const row = Number(entity.metadata.row);
            const col = Number(entity.metadata.col);
            const x = -settings.extent + (2 * settings.extent * col) / (settings.cols - 1);
            const y = settings.extent - (2 * settings.extent * row) / (settings.rows - 1);
            const expected = oracleCell(x, y, settings.maxIterations);
            expect(entity.metadata.converged).toBe(expected.converged);
            if (expected.converged) expect(entity.metadata.root).toBe(expected.root);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
