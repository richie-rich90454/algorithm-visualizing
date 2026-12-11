/**
 * cactus-maximum-independent-set-dp.test.ts - Exhaustive vertex-subset oracle,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cactus-maximum-independent-set-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Largest independent set by trying every vertex subset. */
function bruteForce(vertices: number, edges: [number, number][]): number {
    let best = 0;
    for (let mask = 0; mask < 1 << vertices; mask += 1) {
        let independent = true;
        for (const [u, v] of edges) {
            if ((mask & (1 << u)) !== 0 && (mask & (1 << v)) !== 0) {
                independent = false;
                break;
            }
        }
        if (!independent) continue;
        let count = 0;
        for (let i = 0; i < vertices; i += 1) if (mask & (1 << i)) count += 1;
        if (count > best) best = count;
    }
    return best;
}

describe("CactusMaximumIndependentSetDp", () => {
    it("matches exhaustive subset search on several cacti", () => {
        const cases: { vertices: number; edges: [number, number][] }[] = [
            {
                vertices: 8,
                edges: [
                    [0, 1], [1, 2], [2, 0], [0, 3], [3, 4],
                    [4, 0], [2, 5], [5, 6], [6, 7], [7, 5],
                ],
            },
            {
                vertices: 6,
                edges: [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4], [4, 2], [4, 5]],
            },
            { vertices: 5, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]] },
            { vertices: 4, edges: [[0, 1], [1, 2]] },
            { vertices: 6, edges: [[0, 1], [2, 3], [4, 5]] },
        ];
        for (const task of cases) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(bruteForce(task.vertices, task.edges));
        }
    });

    it("returns 3 for the default cactus", () => {
        const frames = collect();
        expect(frames[frames.length - 1]?.meta.answer).toBe(3);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
