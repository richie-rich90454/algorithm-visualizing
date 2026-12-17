/** aca-low-rank.test.ts - Independent reconstruction and pivot checks. */

import { describe, expect, it } from "vitest";
import mod from "./aca-low-rank";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

function reconstruct(U: number[][], V: number[][]): number[][] {
    const rows = U[0]?.length ?? 0;
    const cols = V[0]?.length ?? 0;
    return Array.from({ length: rows }, (_, i) =>
        Array.from({ length: cols }, (_, j) =>
            U.reduce((total, column, k) => total + column[i]! * V[k]![j]!, 0),
        ),
    );
}

describe("Adaptive cross approximation", () => {
    it("reconstructs a rank-r matrix from its factors", () => {
        const input = mod.defaultInput as { rows: number; cols: number; rank: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.rows, input.cols);
        const matrix = frames[0]!.meta["residual"] as number[][];
        const last = frames[frames.length - 1]!.meta;
        const U = last["U"] as number[][];
        const V = last["V"] as number[][];
        expect(Number(last["rankUsed"])).toBe(input.rank);
        expect(Number(last["error"])).toBeLessThan(1e-6);

        const approximation = reconstruct(U, V);
        matrix.forEach((row, i) =>
            row.forEach((value, j) => {
                expect(approximation[i]![j]!).toBeCloseTo(value, 6);
            }),
        );
    });

    it("always pivots on the largest residual entry", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (String(frame.meta["phase"]) !== "pivot") continue;
            const residual = frame.meta["residual"] as number[][];
            let best = 0;
            for (const row of residual)
                for (const value of row) best = Math.max(best, Math.abs(value));
            expect(Math.abs(Number(frame.meta["pivotValue"]))).toBeCloseTo(best, 12);
        }
    });

    it("subtracts exactly the outer product of the reported factors", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (let index = 0; index + 1 < frames.length; index += 1) {
            const frame = frames[index]!;
            const next = frames[index + 1]!;
            if (
                String(frame.meta["phase"]) !== "factors" ||
                String(next.meta["phase"]) !== "update"
            ) {
                continue;
            }
            const before = frame.meta["residual"] as number[][];
            const after = next.meta["residual"] as number[][];
            const U = frame.meta["U"] as number[][];
            const V = frame.meta["V"] as number[][];
            const k = U.length - 1;
            before.forEach((row, i) =>
                row.forEach((value, j) => {
                    const expected = value - U[k]![i]! * V[k]![j]!;
                    expect(after[i]![j]!).toBeCloseTo(expected, 12);
                }),
            );
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
