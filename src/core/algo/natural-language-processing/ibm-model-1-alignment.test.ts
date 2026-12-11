/**
 * ibm-model-1-alignment.test.ts - Column normalization, argmax alignment,
 * EM likelihood monotonicity, frame shape, pseudocode coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ibm-model-1-alignment";
import type { VisualFrame } from "@/types";

interface Pair {
    source: string[];
    target: string[];
}

interface Input {
    pairs: Pair[];
    iterations: number;
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("IBM Model 1 Word Alignment", () => {
    const input = mod.defaultInput as Input;
    const final = framesOf(input).at(-1)!;
    const sourceVocabulary = final.meta["sourceVocabulary"] as string[];
    const targetVocabulary = final.meta["targetVocabulary"] as string[];

    it("normalizes every target column to one", () => {
        const table = final.meta["tTable"] as number[][];
        for (let c = 0; c < targetVocabulary.length; c += 1) {
            const columnSum = table.reduce((sum, row) => sum + (row[c] ?? 0), 0);
            expect(columnSum).toBeCloseTo(1, 9);
        }
    });

    it("reports each source word's argmax target as its alignment", () => {
        const table = final.meta["tTable"] as number[][];
        const alignment = final.meta["alignment"] as string[];
        table.forEach((row, r) => {
            let bestIndex = 0;
            row.forEach((value, c) => {
                if (value > (row[bestIndex] ?? -1)) {
                    bestIndex = c;
                }
            });
            expect(alignment[r]).toBe(targetVocabulary[bestIndex]);
            expect(sourceVocabulary[r]).toBeDefined();
        });
    });

    it("never decreases the corpus log-likelihood", () => {
        let previous = Number.NEGATIVE_INFINITY;
        for (const frame of framesOf(input)) {
            const value = frame.meta["logLikelihood"];
            if (typeof value === "number") {
                expect(value).toBeGreaterThanOrEqual(previous - 1e-9);
                previous = value;
            }
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = framesOf(input);
        expect(frames.length).toBe(input.iterations * 2 + 2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(sourceVocabulary.length * targetVocabulary.length);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(input)).toEqual(framesOf(input));
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(input.iterations * 2 + 2);
        expect(generator.next().done).toBe(true);
    });
});
