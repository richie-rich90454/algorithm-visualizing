/**
 * maximal-bicliques.test.ts – Reported bicliques compared with exhaustive
 * subset search, plus frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximal-bicliques";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

function referenceBicliques(
    left: string[],
    right: string[],
    edges: Array<[string, string]>,
): string[] {
    const incidence = new Set(edges.map(([l, r]) => `${l}|${r}`));
    const result: string[] = [];
    const format = (l: string[], r: string[]): string => `L={${l.join(",")}} R={${r.join(",")}}`;
    for (let lm = 1; lm < 1 << left.length; lm += 1) {
        const lSet = left.filter((_, index) => (lm & (1 << index)) !== 0);
        for (let rm = 1; rm < 1 << right.length; rm += 1) {
            const rSet = right.filter((_, index) => (rm & (1 << index)) !== 0);
            const complete = lSet.every((l) => rSet.every((r) => incidence.has(`${l}|${r}`)));
            if (!complete) continue;
            const canAddLeft = left.some(
                (l) => !lSet.includes(l) && rSet.every((r) => incidence.has(`${l}|${r}`)),
            );
            const canAddRight = right.some(
                (r) => !rSet.includes(r) && lSet.every((l) => incidence.has(`${l}|${r}`)),
            );
            if (!canAddLeft && !canAddRight) result.push(format(lSet, rSet));
        }
    }
    return result.sort();
}

describe("Maximal Bicliques", () => {
    it("matches brute force on small bipartite graphs", () => {
        const cases: Array<{ left: string[]; right: string[]; edges: Array<[string, string]> }> = [
            {
                left: ["a", "b", "c"],
                right: ["x", "y", "z"],
                edges: [
                    ["a", "x"],
                    ["a", "y"],
                    ["b", "x"],
                    ["b", "y"],
                    ["b", "z"],
                    ["c", "z"],
                ],
            },
            {
                left: ["a", "b"],
                right: ["x", "y", "z"],
                edges: [
                    ["a", "x"],
                    ["a", "y"],
                    ["a", "z"],
                    ["b", "x"],
                ],
            },
            {
                left: ["a", "b", "c", "d"],
                right: ["w", "x"],
                edges: [
                    ["a", "w"],
                    ["a", "x"],
                    ["b", "w"],
                    ["b", "x"],
                    ["c", "w"],
                    ["d", "x"],
                ],
            },
        ];
        for (const { left, right, edges } of cases) {
            const frames = collect({ left, right, edges });
            checkFrames(frames);
            const final = frames[frames.length - 1];
            const reported = (final?.meta.bicliques as string[]) ?? [];
            expect([...reported].sort()).toEqual(referenceBicliques(left, right, edges));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(20000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
