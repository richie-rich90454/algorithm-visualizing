/**
 * one-factorization.test.ts - Independent structural validation of the
 * matching decomposition, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./one-factorization";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function allEdges(vertices: string[]): Set<string> {
    const edges = new Set<string>();
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            const a = vertices[i] as string;
            const b = vertices[j] as string;
            edges.add(a < b ? `${a}-${b}` : `${b}-${a}`);
        }
    }
    return edges;
}

describe("OneFactorization", () => {
    it("partitions every edge of the complete graph into perfect matchings", () => {
        for (const vertices of [
            ["A", "B"],
            ["A", "B", "C", "D"],
            ["A", "B", "C", "D", "E", "F"],
            ["v1", "v2", "v3", "v4", "v5", "v6", "v7", "v8"],
        ]) {
            const frames = collect({ vertices });
            const last = frames.at(-1) as VisualFrame;
            const factors = (last.meta["factorList"] as string[]).map((entry) => entry.split(","));
            expect(factors.length).toBe(vertices.length - 1);

            const used = new Set<string>();
            for (const factor of factors) {
                expect(factor.length).toBe(vertices.length / 2);
                const covered = new Set<string>();
                for (const edge of factor) {
                    const [a, b] = edge.split("-") as [string, string];
                    expect(covered.has(a)).toBe(false);
                    expect(covered.has(b)).toBe(false);
                    covered.add(a);
                    covered.add(b);
                    expect(used.has(edge)).toBe(false);
                    used.add(edge);
                }
                expect(covered.size).toBe(vertices.length);
            }
            expect(used).toEqual(allEdges(vertices));
        }
    });

    it("refuses an odd vertex set without throwing", () => {
        const frames = collect({ vertices: ["A", "B", "C", "D", "E"] });
        expect(frames.length).toBe(1);
        expect(frames[0]?.meta["factors"]).toBe(0);
    });

    it("emits well-formed graph frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
