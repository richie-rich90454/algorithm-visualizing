/**
 * decremental-sssp.test.ts – Tests for decremental BFS distances.
 */

import { describe, expect, it } from "vitest";
import decremental from "./decremental-sssp";
import type { VisualFrame } from "@/types";

type Input = {
    vertices: string[];
    edges: Array<[string, string]>;
    source: string;
    deletions: Array<[string, string]>;
};

function collect(input: unknown = decremental.defaultInput): VisualFrame[] {
    return [...decremental.run(input)];
}

/** Independent fresh BFS after the first `count` deletions. */
function freshBfs(input: Input, count: number): number[] {
    const adj = new Map<string, Set<string>>(input.vertices.map((v) => [v, new Set<string>()]));
    for (const [a, b] of input.edges) {
        adj.get(a)?.add(b);
        adj.get(b)?.add(a);
    }
    for (let i = 0; i < count; i += 1) {
        const [a, b] = input.deletions[i] as [string, string];
        adj.get(a)?.delete(b);
        adj.get(b)?.delete(a);
    }
    const dist = new Map<string, number>([[input.source, 0]]);
    const queue = [input.source];
    while (queue.length > 0) {
        const v = queue.shift() as string;
        for (const w of adj.get(v) ?? []) {
            if (!dist.has(w)) {
                dist.set(w, (dist.get(v) as number) + 1);
                queue.push(w);
            }
        }
    }
    return input.vertices.map((v) => dist.get(v) ?? -1);
}

describe("Decremental SSSP", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? 0).toBeLessThan(decremental.pseudocode?.length ?? 0);
        });
    });

    it("terminates", () => {
        expect(collect().length).toBeLessThan(1000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("keeps distances equal to a fresh BFS after every deletion", () => {
        const input = decremental.defaultInput as Input;
        const summaries = collect()
            .filter((f) => f.codeLineNumber === 5)
            .map((f) => f.meta.distances as number[]);
        expect(summaries.length).toBe(input.deletions.length);
        summaries.forEach((distances, i) => {
            expect(distances).toEqual(freshBfs(input, i + 1));
        });
    });

    it("exercises both support loss and cascading repairs", () => {
        const lines = new Set(collect().map((f) => f.codeLineNumber));
        expect(lines.has(2)).toBe(true);
        expect(lines.has(4)).toBe(true);
    });
});
