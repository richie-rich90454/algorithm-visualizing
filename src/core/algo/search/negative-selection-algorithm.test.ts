/**
 * negative-selection-algorithm.test.ts – Property oracle, frame contract,
 * determinism.
 *
 * The oracle re-derives the self set from the first frame and re-checks the
 * defining property of every accepted detector with its own Hamming distance.
 */

import { describe, expect, it } from "vitest";
import nsa from "./negative-selection-algorithm";

function collect(input: unknown) {
    return [...nsa.run(input)];
}

const RADIUS = 2;

function hamming(a: string, b: string): number {
    let distance = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        if (a[i] !== b[i]) distance += 1;
    }
    return distance + Math.abs(a.length - b.length);
}

/** Rebuild the displayed rows of a frame from its cells. */
function rowsOf(frame: ReturnType<typeof collect>[number]): string[] {
    const rows: string[] = [];
    for (const entity of frame.entities) {
        const row = entity.metadata.row as number;
        rows[row] = (rows[row] ?? "") + entity.label;
    }
    return rows;
}

describe("NegativeSelectionAlgorithm", () => {
    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(nsa.defaultInput);
        const lineCount = nsa.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(5);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("grid");
            expect(frame.edges).toEqual([]);
            frame.entities.forEach((entity) => {
                expect(entity.type).toBe("cell");
            });
        });
    });

    it("keeps every accepted detector outside the self radius", () => {
        const frames = collect(nsa.defaultInput);
        const self = rowsOf(frames[0]!);
        expect(self.length).toBeGreaterThan(0);

        const accepted = frames.filter((frame) => frame.codeLineNumber === 3);
        expect(accepted.length).toBeGreaterThan(0);
        for (const frame of accepted) {
            const detector = frame.meta.detector as string;
            for (const selfString of self) {
                expect(hamming(detector, selfString)).toBeGreaterThan(RADIUS);
            }
        }
    });

    it("classifies samples consistently with the detector set", () => {
        const frames = collect(nsa.defaultInput);
        const self = rowsOf(frames[0]!);
        const detectors = frames
            .filter((frame) => frame.codeLineNumber === 3)
            .map((frame) => frame.meta.detector as string);

        const classified = frames.filter((frame) => frame.codeLineNumber === 5);
        expect(classified.length).toBeGreaterThan(0);
        for (const frame of classified) {
            const sample = frame.meta.sample as string;
            const nearest = detectors.reduce(
                (min, detector) => Math.min(min, hamming(sample, detector)),
                Infinity,
            );
            const oracle = nearest <= RADIUS ? "non-self" : "self";
            expect(frame.meta.verdict).toBe(oracle);
        }

        expect(self[0]).toBeDefined();
    });

    it("never labels a self string as non-self", () => {
        const frames = collect(nsa.defaultInput);
        const self = rowsOf(frames[0]!);
        for (const frame of frames.filter((f) => f.codeLineNumber === 5)) {
            if (self.includes(frame.meta.sample as string)) {
                expect(frame.meta.verdict).toBe("self");
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(nsa.defaultInput).map((frame) => frame.codeLineNumber));
        const lineCount = nsa.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic for the same seed and differs across seeds", () => {
        const first = collect(nsa.defaultInput);
        const second = collect(nsa.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));

        const other = collect({ seed: 987654, detectors: 5, attempts: 60 });
        expect(other.map((frame) => frame.description)).not.toEqual(
            first.map((frame) => frame.description),
        );
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of nsa.run(nsa.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});
