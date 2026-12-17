/**
 * sigma-coloring.test.ts - Independent brute-force oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./sigma-coloring";
import type { VisualFrame } from "@/types";

const GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

const LABELS = Object.keys(GRAPH).sort();
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "E"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
];

function sums(color: Map<string, number>): Map<string, number> {
    const out = new Map<string, number>();
    for (const label of LABELS) {
        out.set(
            label,
            (GRAPH[label] ?? []).reduce((total, nb) => total + (color.get(nb) ?? 0), 0),
        );
    }
    return out;
}

function valid(color: Map<string, number>): boolean {
    const value = sums(color);
    return EDGES.every(([u, v]) => value.get(u) !== value.get(v));
}

function bruteForceMinimum(): number {
    for (let k = 1; k <= LABELS.length; k += 1) {
        const total = k ** LABELS.length;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            const color = new Map<string, number>();
            for (const label of LABELS) {
                color.set(label, rest % k);
                rest = Math.floor(rest / k);
            }
            if (valid(color)) return k;
        }
    }
    return LABELS.length;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Sigma Coloring", () => {
    it("matches the brute-force minimum", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.at(-1)?.meta["chromaticNumber"]).toBe(bruteForceMinimum());
    });

    it("returns a coloring whose neighbor sums differ on every edge", () => {
        const final = collect(mod.defaultInput).at(-1)!;
        const color = new Map<string, number>();
        for (const entry of final.meta["colors"] as string[]) {
            const [label, value] = entry.split(":");
            color.set(label!, Number(value));
        }
        expect(valid(color)).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
