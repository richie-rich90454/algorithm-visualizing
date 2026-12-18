import { describe, expect, it } from "vitest";
import mod from "./fractional-chromatic-number";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    value?: number;
    weights?: number[];
    feasible?: boolean;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function valueFor(edges: Array<[string, string]>): number {
    const frames = [...mod.run({ edges })];
    checkFrames(frames);
    return (frames[frames.length - 1]!.meta as FrameMeta).value!;
}

describe("Fractional Chromatic Number", () => {
    it("gives 5/2 on the five-cycle", () => {
        expect(
            valueFor([
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "E"],
                ["E", "A"],
            ]),
        ).toBeCloseTo(2.5, 6);
    });

    it("matches the chromatic number on complete and bipartite graphs", () => {
        expect(
            valueFor([
                ["A", "B"],
                ["A", "C"],
                ["A", "D"],
                ["B", "C"],
                ["B", "D"],
                ["C", "D"],
            ]),
        ).toBeCloseTo(4, 6);
        expect(
            valueFor([
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
            ]),
        ).toBeCloseTo(2, 6);
        expect(
            valueFor([
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "E"],
                ["E", "F"],
                ["F", "A"],
            ]),
        ).toBeCloseTo(2, 6);
    });

    it("gives one on an edgeless graph", () => {
        expect(valueFor([["A", "A"]] as Array<[string, string]>)).toBeCloseTo(1, 6);
    });

    it("returns a feasible fractional clique", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.feasible).toBe(true);
        for (const weight of meta.weights!) expect(weight).toBeGreaterThanOrEqual(-1e-9);
        const labels = [...new Set(input.edges.flatMap(([a, b]) => [a, b]))].sort();
        for (let a = 0; a < labels.length; a += 1) {
            for (let b = a + 1; b < labels.length; b += 1) {
                const adjacent = input.edges.some(
                    ([x, y]) =>
                        (x === labels[a] && y === labels[b]) ||
                        (x === labels[b] && y === labels[a]),
                );
                if (!adjacent) {
                    expect((meta.weights![a] ?? 0) + (meta.weights![b] ?? 0)).toBeLessThanOrEqual(
                        1 + 1e-6,
                    );
                }
            }
        }
        expect(meta.weights!.reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(meta.value!, 6);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
