/**
 * laplacian-energy.test.ts - Closed-form Laplacian spectra as an independent
 * oracle, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./laplacian-energy";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function laplacianEnergy(eigenvalues: number[], edgeCount: number): number {
    const n = eigenvalues.length;
    const mean = (2 * edgeCount) / n;
    return eigenvalues.reduce((sum, value) => sum + Math.abs(value - mean), 0);
}

function cycleSpectrum(n: number): number[] {
    return Array.from({ length: n }, (_, k) => 2 - 2 * Math.cos((2 * Math.PI * k) / n));
}

function pathSpectrum(n: number): number[] {
    return Array.from({ length: n }, (_, k) => 2 - 2 * Math.cos((Math.PI * k) / n));
}

describe("Laplacian Energy", () => {
    it("matches closed-form spectra on known graphs", () => {
        const cases: Array<{ adjacency: Adjacency; eigenvalues: number[]; edges: number }> = [
            {
                adjacency: (mod.defaultInput as { graph: Adjacency }).graph,
                eigenvalues: cycleSpectrum(5),
                edges: 5,
            },
            {
                adjacency: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] },
                eigenvalues: pathSpectrum(5),
                edges: 4,
            },
            {
                adjacency: {
                    A: ["B", "C", "D"],
                    B: ["A", "C", "D"],
                    C: ["A", "B", "D"],
                    D: ["A", "B", "C"],
                },
                eigenvalues: [0, 4, 4, 4],
                edges: 6,
            },
            {
                adjacency: { A: ["B", "C", "D", "E"], B: ["A"], C: ["A"], D: ["A"], E: ["A"] },
                eigenvalues: [0, 1, 1, 1, 5],
                edges: 4,
            },
        ];
        for (const { adjacency, eigenvalues, edges } of cases) {
            const last = collect({ graph: adjacency }).at(-1)!;
            expect(last.meta["energy"] as number).toBeCloseTo(
                laplacianEnergy(eigenvalues, edges),
                9,
            );
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
