/**
 * roman-domination-exact.test.ts - Independent three-label brute force,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./roman-domination-exact";

type Adjacency = Record<string, string[]>;

/** Enumerate every labeling in {0,1,2}^V and keep the valid ones. */
function bruteForceRoman(adjacency: Adjacency): number {
    const vertices = Object.keys(adjacency).sort();
    const n = vertices.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i] as const));
    let best = Number.POSITIVE_INFINITY;
    const total = 3 ** n;
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        const labels = new Array<number>(n).fill(0);
        for (let i = 0; i < n; i += 1) {
            labels[i] = rest % 3;
            rest = Math.floor(rest / 3);
        }
        let weight = 0;
        let valid = true;
        for (let i = 0; i < n; i += 1) {
            weight += labels[i] ?? 0;
            if ((labels[i] ?? 0) !== 0) {
                continue;
            }
            const defended = (adjacency[vertices[i]!] ?? [])
                .map(String)
                .some((neighbor) => labels[index.get(neighbor) ?? -1] === 2);
            if (!defended) {
                valid = false;
                break;
            }
        }
        if (valid) {
            best = Math.min(best, weight);
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("Roman Domination", () => {
    it("matches three-label brute force and reports a valid function", () => {
        const cases: Adjacency[] = [
            (mod.defaultInput as { adjacency: Adjacency }).adjacency,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: [], B: [], C: [] },
        ];
        for (const adjacency of cases) {
            const frames = [...mod.run({ adjacency })];
            const final = frames[frames.length - 1];
            const expected = bruteForceRoman(adjacency);
            expect(final?.meta["romanNumber"]).toBe(expected);
            const labels = final?.meta["function"] as Record<string, number>;
            const weight = Object.values(labels).reduce((acc, value) => acc + value, 0);
            expect(weight).toBe(expected);
            for (const [vertex, value] of Object.entries(labels)) {
                if (value !== 0) {
                    continue;
                }
                const defended = (adjacency[vertex] ?? [])
                    .map(String)
                    .some((neighbor) => labels[neighbor] === 2);
                expect(defended).toBe(true);
            }
        }
    });

    it("emits well-formed deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(2000);
    });
});
