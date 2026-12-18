/**
 * harary-index.test.ts - Floyd-Warshall oracle, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./harary-index";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function floydHarary(adjacency: Adjacency): number {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat().map(String)]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const dist = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
    );
    for (const [from, targets] of Object.entries(adjacency)) {
        const a = index.get(from);
        if (a === undefined) continue;
        for (const target of targets) {
            const b = index.get(String(target));
            if (b === undefined || a === b) continue;
            (dist[a] as number[])[b] = 1;
            (dist[b] as number[])[a] = 1;
        }
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const through =
                    ((dist[i] as number[])[k] as number) + ((dist[k] as number[])[j] as number);
                if (through < ((dist[i] as number[])[j] as number)) {
                    (dist[i] as number[])[j] = through;
                }
            }
        }
    }
    let total = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const d = (dist[i] as number[])[j] as number;
            if (Number.isFinite(d) && d > 0) total += 1 / d;
        }
    }
    return total;
}

describe("Harary Index", () => {
    it("matches a Floyd-Warshall oracle on several graphs", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { adjacency: Adjacency }).adjacency,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: [], B: [], C: [] },
        ];
        for (const adjacency of graphs) {
            const last = collect({ adjacency }).at(-1)!;
            expect(last.meta["hararyIndex"] as number).toBeCloseTo(floydHarary(adjacency), 9);
        }
        expect(
            collect({
                adjacency: { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"], E: [] },
            }).at(-1)?.meta["hararyIndex"],
        ).toBeCloseTo(5, 9);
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
