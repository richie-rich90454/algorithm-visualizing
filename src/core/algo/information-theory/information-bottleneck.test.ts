/**
 * information-bottleneck.test.ts - Entropy-based objective oracle, monotone
 * descent, assignment normalization, limiting behavior, frame shape, line
 * coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./information-bottleneck";
import type { VisualFrame } from "@/types";

interface Input {
    pxy: number[][];
    clusters: number;
    beta: number;
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function entropy(probs: number[]): number {
    return -probs.reduce((sum, p) => (p > 0 ? sum + p * Math.log(p) : sum), 0);
}

/** Independent objective from the entropy decomposition, not the KL sums. */
function oracleObjective(
    pxy: number[][],
    ptx: number[][],
    beta: number,
): { iXT: number; iTY: number; L: number } {
    const px = pxy.map((row) => row.reduce((sum, value) => sum + value, 0));
    const ys = pxy[0]?.length ?? 0;
    const py = Array.from({ length: ys }, (_, y) =>
        pxy.reduce((sum, row) => sum + (row[y] ?? 0), 0),
    );
    const clusters = ptx[0]?.length ?? 0;
    const pt = Array.from({ length: clusters }, (_, t) =>
        ptx.reduce((sum, row, x) => sum + (px[x] ?? 0) * (row[t] ?? 0), 0),
    );
    const hT = entropy(pt);
    const hTX = ptx.reduce((sum, row, x) => sum + (px[x] ?? 0) * entropy(row), 0);
    const iXT = hT - hTX;
    const hY = entropy(py);
    let hYT = 0;
    for (let t = 0; t < clusters; t += 1) {
        for (let y = 0; y < ys; y += 1) {
            let pty = 0;
            for (let x = 0; x < ptx.length; x += 1) pty += (ptx[x]?.[t] ?? 0) * (pxy[x]?.[y] ?? 0);
            if (pty > 0) hYT -= pty * Math.log(pty / (pt[t] ?? 1));
        }
    }
    const iTY = hY - hYT;
    return { iXT, iTY, L: iXT - beta * iTY };
}

describe("Information Bottleneck", () => {
    it("reports an objective consistent with the entropy decomposition", () => {
        const input = mod.defaultInput as Input;
        const last = collect().at(-1)!;
        const ptx = last.meta["ptx"] as number[][];
        const expected = oracleObjective(input.pxy, ptx, input.beta);
        expect(last.meta["iXT"] as number).toBeCloseTo(expected.iXT, 5);
        expect(last.meta["iTY"] as number).toBeCloseTo(expected.iTY, 5);
        expect(last.meta["objective"] as number).toBeCloseTo(expected.L, 5);
    });

    it("never increases the objective from one iteration to the next", () => {
        const objectives = collect()
            .filter((frame) => String(frame.description).startsWith("I(X;T) ="))
            .map((frame) => frame.meta["objective"] as number);
        expect(objectives.length).toBeGreaterThan(2);
        for (let i = 1; i < objectives.length; i += 1) {
            expect(objectives[i]!).toBeLessThanOrEqual(objectives[i - 1]! + 1e-6);
        }
    });

    it("keeps every assignment row and the cluster prior normalized", () => {
        const last = collect().at(-1)!;
        const ptx = last.meta["ptx"] as number[][];
        for (const row of ptx) {
            expect(row.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 5);
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThanOrEqual(1);
            }
        }
        const pt = last.meta["pt"] as number[];
        expect(pt.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 5);
    });

    it("collapses to the prior when beta is zero", () => {
        const last = collect({ clusters: 2, beta: 0.01 }).at(-1)!;
        const ptx = last.meta["ptx"] as number[][];
        for (let x = 1; x < ptx.length; x += 1) {
            expect(ptx[x]![0]!).toBeCloseTo(ptx[0]![0]!, 4);
            expect(ptx[x]![1]!).toBeCloseTo(ptx[0]![1]!, 4);
        }
    });

    it("preserves almost all of Y when beta is large and Y is determined by X", () => {
        const pxy = [
            [0.25, 0],
            [0.25, 0],
            [0, 0.25],
            [0, 0.25],
        ];
        const last = collect({ pxy, clusters: 2, beta: 50 }).at(-1)!;
        expect(last.meta["iTY"] as number).toBeGreaterThan(0.6);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.pxy.length * input.clusters);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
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
