/**
 * differential-growth.test.ts - Independent ring and length invariants,
 * initial-circle oracle, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./differential-growth";

interface Input {
    nodes: number;
    iterations: number;
    radius: number;
    maxLen: number;
    minDist: number;
    repulsion: number;
    attraction: number;
    step: number;
    seed: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);

        // Closed ring: as many edges as nodes, and every node has degree two.
        expect(frame.edges.length).toBe(frame.entities.length);
        const degree = new Map<string, number>();
        for (const edge of frame.edges) {
            degree.set(edge.sourceId, (degree.get(edge.sourceId) ?? 0) + 1);
            degree.set(edge.targetId, (degree.get(edge.targetId) ?? 0) + 1);
        }
        expect(degree.size).toBe(frame.entities.length);
        for (const count of degree.values()) expect(count).toBe(2);

        expect(frame.meta["area"]).toBeGreaterThan(0);
        expect(frame.meta["perimeter"]).toBeGreaterThan(0);
        expect(frame.meta["nodeCount"]).toBeLessThan(240);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Differential Growth", () => {
    it("starts from a circle matching the analytic perimeter and area", () => {
        const input = mod.defaultInput as Input;
        const first = collect(input)[0]!;
        const expectedPerimeter = 2 * Math.PI * input.radius;
        const expectedArea = Math.PI * input.radius ** 2;
        expect(first.meta["nodeCount"]).toBe(input.nodes);
        const ratio = (first.meta["perimeter"] as number) / expectedPerimeter;
        expect(ratio).toBeGreaterThan(0.85);
        expect(ratio).toBeLessThan(1.15);
        expect(first.meta["area"] as number).toBeGreaterThan(expectedArea * 0.7);
        expect(first.meta["area"] as number).toBeLessThan(expectedArea * 1.3);
    });

    it("never leaves an edge longer than the maximum after splitting", () => {
        const input = mod.defaultInput as Input;
        for (const frame of collect(input)) {
            if (frame.codeLineNumber !== 4) continue;
            expect(frame.meta["maxEdge"] as number).toBeLessThanOrEqual(input.maxLen + 0.01);
        }
    });

    it("never decreases the node count", () => {
        const counts = collect().map((frame) => frame.meta["nodeCount"] as number);
        for (let i = 1; i < counts.length; i += 1) expect(counts[i]!).toBeGreaterThanOrEqual(counts[i - 1]!);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), mod.defaultInput as Input);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
