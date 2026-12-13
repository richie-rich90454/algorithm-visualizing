/**
 * graph-entropy.test.ts – Checks against closed forms for complete and empty
 * graphs.
 */

import { describe, expect, it } from "vitest";
import module from "./graph-entropy";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; type: string; state: string }>;
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function frames(input: unknown = module.defaultInput): Frame[] {
    return [...module.run(input)] as unknown as Frame[];
}

function finalEntropy(input: unknown): number {
    const all = frames(input);
    return (all[all.length - 1] as Frame).meta.entropy as number;
}

describe("GraphEntropy", () => {
    it("matches the complete-graph and empty-graph closed forms", () => {
        const k4 = [
            [0, 1],
            [0, 2],
            [0, 3],
            [1, 2],
            [1, 3],
            [2, 3],
        ];
        expect(finalEntropy({ n: 4, edges: k4 })).toBeCloseTo(Math.log2(3), 6);
        expect(finalEntropy({ n: 4, edges: [] })).toBeCloseTo(2, 6);
    });

    it("produces a valid spectrum and nonnegative entropy by default", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const eigenvalues = last.meta.eigenvalues as number[];
        expect(eigenvalues.length).toBe(6);
        expect(eigenvalues.reduce((a, b) => a + b, 0)).toBeCloseTo(6, 5);
        for (const value of eigenvalues) {
            expect(value).toBeGreaterThanOrEqual(-1e-9);
            expect(value).toBeLessThanOrEqual(2 + 1e-9);
        }
        expect(last.meta.entropy as number).toBeGreaterThanOrEqual(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = module.pseudocode?.length ?? 0;
        const seen = new Set<number>();
        frames().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("matrix");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
            }
        });
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
