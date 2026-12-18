/**
 * leverage-centrality.test.ts - Independent formula check, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./leverage-centrality";
import type { VisualFrame } from "@/types";

function neighborSets(edges: Array<[string, string]>): Map<string, Set<string>> {
    const map = new Map<string, Set<string>>();
    for (const [a, b] of edges) {
        if (!map.has(a)) map.set(a, new Set());
        if (!map.has(b)) map.set(b, new Set());
        map.get(a)!.add(b);
        map.get(b)!.add(a);
    }
    return map;
}

/** Independent oracle written straight from the definition. */
function oracleScores(edges: Array<[string, string]>): Record<string, number> {
    const neighbors = neighborSets(edges);
    const out: Record<string, number> = {};
    for (const [v, set] of neighbors) {
        const kv = set.size;
        let sum = 0;
        for (const u of set) {
            const ku = neighbors.get(u)!.size;
            sum += (kv - ku) / (kv + ku);
        }
        out[v] = kv === 0 ? 0 : sum / kv;
    }
    return out;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Leverage Centrality", () => {
    it("matches the definition for every vertex", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = collect();
        const last = frames[frames.length - 1]!;
        const scores = last.meta["scores"] as Record<string, number>;
        const expected = oracleScores(input.edges);
        for (const [label, value] of Object.entries(expected)) {
            expect(scores[label]).toBeCloseTo(value, 5);
        }
        expect(Object.keys(scores).sort()).toEqual(Object.keys(expected).sort());
    });

    it("gives the star center a positive score and its leaves negative scores", () => {
        const edges: Array<[string, string]> = [
            ["C", "L1"],
            ["C", "L2"],
            ["C", "L3"],
        ];
        const last = collect({ edges }).at(-1)!;
        const scores = last.meta["scores"] as Record<string, number>;
        expect(scores["C"]).toBeCloseTo(0.5, 6);
        expect(scores["L1"]).toBeCloseTo(-0.5, 6);
        expect(scores["L2"]).toBeCloseTo(-0.5, 6);
        expect(scores["L3"]).toBeCloseTo(-0.5, 6);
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
