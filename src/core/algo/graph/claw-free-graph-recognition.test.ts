import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import clawFree from "./claw-free-graph-recognition";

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

/** Independent oracle: enumerate every 4-set and test each choice of center. */
function referenceClaws(graph: Record<string, string[]>): Set<string> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const adj = new Map(labels.map((v) => [v, new Set<string>()]));
    for (const [from, targets] of Object.entries(graph)) {
        for (const to of targets) {
            if (from !== to) {
                adj.get(from)?.add(to);
                adj.get(to)?.add(from);
            }
        }
    }
    const result = new Set<string>();
    for (let a = 0; a < labels.length; a += 1) {
        for (let b = a + 1; b < labels.length; b += 1) {
            for (let c = b + 1; c < labels.length; c += 1) {
                for (let d = c + 1; d < labels.length; d += 1) {
                    const group = [
                        labels[a] as string,
                        labels[b] as string,
                        labels[c] as string,
                        labels[d] as string,
                    ];
                    for (const center of group) {
                        const leaves = group.filter((v) => v !== center).sort();
                        const allAdjacent = leaves.every((v) => adj.get(center)?.has(v));
                        const noLeafEdges =
                            !adj.get(leaves[0] as string)?.has(leaves[1] as string) &&
                            !adj.get(leaves[1] as string)?.has(leaves[2] as string) &&
                            !adj.get(leaves[0] as string)?.has(leaves[2] as string);
                        if (allAdjacent && noLeafEdges) {
                            result.add(`${center}:${leaves.join(",")}`);
                        }
                    }
                }
            }
        }
    }
    return result;
}

function collect(input: unknown): VisualFrame[] {
    return [...clawFree.run(input)];
}

describe("Claw-Free Graph Recognition", () => {
    it("matches an independent 4-set oracle on the default graph", () => {
        const graph = (clawFree.defaultInput as { graph: Record<string, string[]> }).graph;
        const expected = referenceClaws(graph);
        const frames = collect(clawFree.defaultInput);
        const last = frames[frames.length - 1];
        expect(new Set(last?.meta.witnesses as string[])).toEqual(expected);
        expect(last?.meta.clawFree).toBe(expected.size === 0);
    });

    it("classifies stars, houses, cycles, complete graphs, and paws", () => {
        const cases: Array<Record<string, string[]>> = [
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D", "E"], D: ["A", "C", "E"], E: ["C", "D"] },
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C", "D"], B: ["A", "C"], C: ["A", "B"], D: ["A"] },
        ];
        const expectedFree = [false, true, true, true, true];
        cases.forEach((graph, i) => {
            const expected = referenceClaws(graph);
            const frames = collect({ graph });
            const last = frames[frames.length - 1];
            expect(new Set(last?.meta.witnesses as string[])).toEqual(expected);
            expect(last?.meta.clawFree).toBe(expectedFree[i]);
        });
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(clawFree.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(clawFree.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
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
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(clawFree.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(clawFree.defaultInput).length;
        expect(count).toBeLessThan(500);
        expect(JSON.stringify(collect(clawFree.defaultInput))).toBe(
            JSON.stringify(collect(clawFree.defaultInput)),
        );
    });
});
