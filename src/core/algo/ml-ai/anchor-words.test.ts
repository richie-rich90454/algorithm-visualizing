/**
 * anchor-words.test.ts - Independent co-occurrence, Gram-Schmidt anchor
 * selection, topic recovery oracle, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, { cooccurrence, normalizeRows } from "./anchor-words";
import type { VisualFrame } from "@/types";

interface Input {
    vocabulary: string[];
    corpus: number[][];
    window: number;
    topics: number;
}

/** Independent anchor selection with modified Gram-Schmidt. */
function oracleAnchors(rows: number[][], topics: number): number[] {
    const chosen: number[] = [];
    const basis: number[][] = [];
    for (let round = 0; round < topics; round += 1) {
        const residuals = rows.map((row) => {
            const vector = row.slice();
            for (const direction of basis) {
                const projection = vector.reduce((sum, value, index) => sum + value * (direction[index] ?? 0), 0);
                for (let index = 0; index < vector.length; index += 1) {
                    vector[index] = (vector[index] ?? 0) - projection * (direction[index] ?? 0);
                }
            }
            return Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
        });
        let best = 0;
        residuals.forEach((value, index) => {
            if (value > (residuals[best] ?? 0)) {
                best = index;
            }
        });
        chosen.push(best);
        const row = rows[best] ?? [];
        const vector = row.slice();
        for (const direction of basis) {
            const projection = vector.reduce((sum, value, index) => sum + value * (direction[index] ?? 0), 0);
            for (let index = 0; index < vector.length; index += 1) {
                vector[index] = (vector[index] ?? 0) - projection * (direction[index] ?? 0);
            }
        }
        const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
        basis.push(vector.map((value) => value / norm));
    }
    return chosen;
}

function solve(matrix: number[][], rhs: number[][]): number[][] {
    const n = matrix.length;
    const cols = rhs[0]?.length ?? 0;
    const a = matrix.map((row, i) => [...row, ...(rhs[i] ?? [])]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        [a[col], a[pivot]] = [a[pivot] ?? [], a[col] ?? []];
        const diagonal = a[col]?.[col] ?? 1;
        for (let j = col; j < n + cols; j += 1) {
            a[col]![j] = (a[col]?.[j] ?? 0) / diagonal;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            for (let j = col; j < n + cols; j += 1) {
                a[row]![j] = (a[row]?.[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    return a.map((row) => row.slice(n));
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Anchor Words Topic Model", () => {
    const input = mod.defaultInput as Input;

    it("counts co-occurrences independently and normalizes rows", () => {
        const counts = cooccurrence(input.vocabulary.length, input.corpus, input.window);
        const expected: number[][] = Array.from({ length: input.vocabulary.length }, () => new Array<number>(input.vocabulary.length).fill(0));
        input.corpus.forEach((sentence) => {
            sentence.forEach((token, i) => {
                for (let offset = 1; offset <= input.window; offset += 1) {
                    for (const j of [i - offset, i + offset]) {
                        if (j >= 0 && j < sentence.length) {
                            expected[token]![sentence[j] ?? 0] = (expected[token]?.[sentence[j] ?? 0] ?? 0) + 1;
                        }
                    }
                }
            });
        });
        expect(counts).toEqual(expected);
        const normalized = normalizeRows(counts);
        normalized.forEach((row, index) => {
            const total = (expected[index] ?? []).reduce((sum, value) => sum + value, 0);
            if (total > 0) {
                expect(row.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
            }
        });
    });

    it("selects the same anchors and recovers the same topics as the oracle", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const counts = cooccurrence(input.vocabulary.length, input.corpus, input.window);
        const normalized = normalizeRows(counts);
        const anchors = oracleAnchors(normalized, input.topics);
        const final = frames[frames.length - 1];
        const reported = String(final?.meta["anchors"]).split(",").filter((value) => value.length > 0);
        expect(reported).toEqual(anchors.map((index) => input.vocabulary[index]));

        const anchorBlock = anchors.map((row) => anchors.map((col) => normalized[row]?.[col] ?? 0));
        const anchorRows = anchors.map((row) => normalized[row] ?? []);
        const raw = solve(anchorBlock, anchorRows);
        const topics = raw.map((row) => {
            const total = row.reduce((sum, value) => sum + Math.max(0, value), 0);
            return row.map((value) => Math.max(0, value) / total);
        });
        const recovered = new Map<string, number>();
        final?.entities.forEach((entity) => recovered.set(`${entity.metadata["row"]}-${entity.metadata["col"]}`, Number(entity.value)));
        topics.forEach((row, r) => row.forEach((value, c) => expect(recovered.get(`${r}-${c}`)).toBeCloseTo(value, 9)));
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
