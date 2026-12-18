/**
 * injective-coloring.test.ts - Independent brute-force oracle on the graph
 * square, frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./injective-coloring";
import type { VisualFrame } from "@/types";

const GRAPH: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

function constraintPairs(): Array<[string, string]> {
    const labels = Object.keys(GRAPH).sort();
    const neighbors = new Map<string, Set<string>>(
        labels.map((label) => [label, new Set<string>()]),
    );
    for (const [u, list] of Object.entries(GRAPH)) {
        for (const v of list) {
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
        }
    }
    const pairs = new Set<string>();
    for (const label of labels) {
        for (const nb of neighbors.get(label)!) {
            const first = label < nb ? `${label}|${nb}` : `${nb}|${label}`;
            pairs.add(first);
            for (const second of neighbors.get(nb)!) {
                if (second === label) continue;
                pairs.add(label < second ? `${label}|${second}` : `${second}|${label}`);
            }
        }
    }
    return [...pairs].map((key) => key.split("|") as [string, string]);
}

function bruteForceMinimum(): number {
    const labels = Object.keys(GRAPH).sort();
    const pairs = constraintPairs();
    for (let k = 1; k <= labels.length; k += 1) {
        const total = k ** labels.length;
        for (let code = 0; code < total; code += 1) {
            let value = code;
            const color = new Map<string, number>();
            for (const label of labels) {
                color.set(label, value % k);
                value = Math.floor(value / k);
            }
            if (pairs.every(([u, v]) => color.get(u) !== color.get(v))) return k;
        }
    }
    return labels.length;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Injective Coloring", () => {
    it("matches the brute-force minimum over the graph square", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.at(-1)?.meta["chromaticNumber"]).toBe(bruteForceMinimum());
        expect(bruteForceMinimum()).toBe(3);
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

    it("never reports a partial coloring that violates a constraint", () => {
        const pairs = constraintPairs();
        for (const frame of collect(mod.defaultInput)) {
            const color = new Map<string, number>();
            for (const entry of frame.meta["colors"] as string[]) {
                const [label, value] = entry.split(":");
                if (value !== "-") color.set(label!, Number(value));
            }
            for (const [u, v] of pairs) {
                if (color.has(u) && color.has(v)) {
                    expect(color.get(u)).not.toBe(color.get(v));
                }
            }
        }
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
