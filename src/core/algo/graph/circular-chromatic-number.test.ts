/**
 * circular-chromatic-number.test.ts - Known-value oracle, witness validation,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./circular-chromatic-number";
import type { VisualFrame } from "@/types";

type Edges = Array<[string, string]>;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function cycle(length: number): Edges {
    const labels = Array.from({ length }, (_, i) => String.fromCharCode(65 + i));
    return labels.map(
        (label, i) => [label, labels[(i + 1) % length] as string] as [string, string],
    );
}

function complete(size: number): Edges {
    const labels = Array.from({ length: size }, (_, i) => String.fromCharCode(65 + i));
    const out: Edges = [];
    for (let i = 0; i < size; i += 1) {
        for (let j = i + 1; j < size; j += 1) out.push([labels[i] as string, labels[j] as string]);
    }
    return out;
}

function circularDistance(a: number, b: number, k: number): number {
    const raw = Math.abs(a - b) % k;
    return Math.min(raw, k - raw);
}

describe("Circular Chromatic Number", () => {
    it("matches known circular chromatic numbers", () => {
        const cases: Array<{ edges: Edges; expected: number }> = [
            { edges: cycle(5), expected: 2.5 },
            { edges: cycle(4), expected: 2 },
            { edges: complete(3), expected: 3 },
            { edges: complete(4), expected: 4 },
            {
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                    ["C", "D"],
                ],
                expected: 2,
            },
        ];
        for (const { edges, expected } of cases) {
            const last = collect({ edges }).at(-1)!;
            expect(last.meta["bestValue"] as number).toBeCloseTo(expected, 9);
        }
    });

    it("returns a witness coloring that satisfies every edge", () => {
        const input = mod.defaultInput as { edges: Edges };
        const last = collect().at(-1)!;
        const coloring = last.meta["bestColoring"] as Record<string, number>;
        const k = last.meta["bestK"] as number;
        const d = last.meta["bestD"] as number;
        for (const [u, v] of input.edges) {
            expect(
                circularDistance(coloring[u] as number, coloring[v] as number, k),
            ).toBeGreaterThanOrEqual(d);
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
