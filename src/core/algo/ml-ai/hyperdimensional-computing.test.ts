/**
 * hyperdimensional-computing.test.ts - Independent majority-vote oracle for
 * the prototypes, cosine ranking, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hyperdimensional-computing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], dim: number): void {
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(dim);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent majority vote: count the votes per dimension, tie goes to +1. */
function majority(vectors: number[][]): number[] {
    const dim = vectors[0]?.length ?? 0;
    const result: number[] = [];
    for (let d = 0; d < dim; d += 1) {
        let plus = 0;
        let minus = 0;
        for (const vector of vectors) {
            if ((vector[d] ?? 0) > 0) {
                plus += 1;
            } else {
                minus += 1;
            }
        }
        result.push(plus >= minus ? 1 : -1);
    }
    return result;
}

function cosine(a: number[], b: number[]): number {
    let dot = 0;
    for (let index = 0; index < a.length; index += 1) {
        dot += (a[index] ?? 0) * (b[index] ?? 0);
    }
    return dot / a.length;
}

describe("HyperdimensionalComputing", () => {
    it("matches an independent majority-vote oracle and cosine ranking", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const dim = Number(frames[0]?.meta["dimension"]);
        checkFrames(frames, dim);
        const labels = frames[0]?.meta["labels"] as number[];
        const itemVectors = frames[0]?.meta["itemVectors"] as number[][];
        const final = frames[frames.length - 1];
        const prototypes = final?.meta["prototypes"] as number[][];
        const similarities = final?.meta["similarities"] as number[];
        const classes = (labels[labels.length - 1] ?? 0) + 1;
        for (let cls = 0; cls < classes; cls += 1) {
            const members = itemVectors.filter((_vector, index) => labels[index] === cls);
            const expected = majority(members);
            expect(prototypes[cls]).toEqual(expected);
            expect(prototypes[cls]?.every((value) => value === 1 || value === -1)).toBe(true);
        }
        const item = itemVectors[0] ?? [];
        const query = item.map((value, index) => (index < 2 ? -value : value));
        for (let cls = 0; cls < classes; cls += 1) {
            expect(similarities[cls]).toBeCloseTo(cosine(prototypes[cls] ?? [], query), 5);
        }
        const best = similarities.indexOf(Math.max(...similarities));
        expect(Number(final?.meta["prediction"])).toBe(best);
    });

    it("is deterministic across runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(15);
        expect(generator.next().done).toBe(true);
    });
});
