/**
 * label-spreading.test.ts – Closed-form linear-system oracle, bounded-score
 * invariant, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./label-spreading";
import type { VisualFrame } from "@/types";

type LabelInput = {
    graph: Record<string, string[]>;
    seeds: Record<string, number>;
    classes: number;
    alpha: number;
    iterations: number;
};

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function gaussianSolve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const m = matrix.map((row, index) => [...row, rhs[index] as number]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = row;
        }
        [m[col], m[pivot]] = [m[pivot] as number[], m[col] as number[]];
        const diagonal = m[col]?.[col] ?? 1;
        for (let c = col; c <= n; c += 1) m[col]![c] = (m[col]![c] as number) / diagonal;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = m[row]?.[col] ?? 0;
            for (let c = col; c <= n; c += 1)
                m[row]![c] = (m[row]![c] as number) - factor * (m[col]![c] as number);
        }
    }
    return m.map((row) => row[n] as number);
}

/** Independent oracle: the closed form F* = (1-alpha)(I - alpha S)^(-1) Y. */
function closedForm(input: LabelInput): Record<string, number[]> {
    const ids = Object.keys(input.graph).sort();
    const n = ids.length;
    const index = new Map(ids.map((id, position) => [id, position]));
    const weights = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    for (const [u, list] of Object.entries(input.graph)) {
        for (const v of list) {
            const a = index.get(u);
            const b = index.get(v);
            if (a === undefined || b === undefined) continue;
            weights[a]![b] = 1;
            weights[b]![a] = 1;
        }
    }
    const degree = weights.map((row) => row.reduce((sum, value) => sum + value, 0));
    const s = weights.map((row, a) =>
        row.map((value, b) =>
            value === 0 || degree[a] === 0 || degree[b] === 0
                ? 0
                : value / Math.sqrt((degree[a] as number) * (degree[b] as number)),
        ),
    );
    const y = ids.map((id) => {
        const row = Array.from({ length: input.classes }, () => 0);
        const seed = input.seeds[id];
        if (seed !== undefined) row[seed] = 1;
        return row;
    });
    const a = s.map((row, i) => row.map((value, j) => (i === j ? 1 : 0) - input.alpha * value));
    const out: Record<string, number[]> = {};
    for (let c = 0; c < input.classes; c += 1) {
        const rhs = y.map((row) => (1 - input.alpha) * (row[c] as number));
        const solution = gaussianSolve(a, rhs);
        ids.forEach((id, i) => {
            out[id] = out[id] ?? [];
            out[id]![c] = solution[i] as number;
        });
    }
    return out;
}

describe("Label Spreading", () => {
    it("matches the closed-form solution", () => {
        const input = mod.defaultInput as LabelInput;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = closedForm(input);
        const got = frames[frames.length - 1]?.meta["scores"] as Record<string, number[]>;
        for (const id of Object.keys(expected)) {
            for (let c = 0; c < input.classes; c += 1) {
                expect(got[id]?.[c]).toBeCloseTo(expected[id]?.[c] as number, 3);
            }
        }
    });

    it("keeps every score inside [0, 1]", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const scores = frame.meta["scores"] as Record<string, number[]> | undefined;
            if (!scores) continue;
            for (const row of Object.values(scores)) {
                for (const value of row) {
                    expect(value).toBeGreaterThanOrEqual(-1e-9);
                    expect(value).toBeLessThanOrEqual(1 + 1e-9);
                }
            }
        }
    });

    it("references every pseudocode line on the default input", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first.map((frame) => frame.meta))).toBe(
            JSON.stringify(second.map((frame) => frame.meta)),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
