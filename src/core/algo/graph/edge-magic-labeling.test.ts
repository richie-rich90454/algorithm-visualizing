/**
 * edge-magic-labeling.test.ts - Independent permutation oracle, frame shape,
 * and determinism checks for Edge-Magic Labeling on the triangle.
 */

import { describe, expect, it } from "vitest";
import mod from "./edge-magic-labeling";

const VERTICES = ["A", "B", "C"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "A"],
];
const ELEMENTS = [...VERTICES, ...EDGES.map(([u, v]) => `${u}${v}`)];

/** Independent oracle: lexicographically first edge-magic permutation. */
function oracle(): number[] | null {
    const values = ELEMENTS.map((_, i) => i + 1);
    const permute = (rest: number[], prefix: number[]): number[] | null => {
        if (rest.length === 0) {
            const label = new Map(ELEMENTS.map((name, i) => [name, prefix[i]!]));
            const sums = EDGES.map(
                ([u, v]) => label.get(u)! + label.get(v)! + label.get(`${u}${v}`)!,
            );
            return sums.every((sum) => sum === sums[0]) ? [...prefix] : null;
        }
        for (let i = 0; i < rest.length; i += 1) {
            const found = permute(
                [...rest.slice(0, i), ...rest.slice(i + 1)],
                [...prefix, rest[i]!],
            );
            if (found) return found;
        }
        return null;
    };
    return permute(values, []);
}

function frames() {
    return [...mod.run(mod.defaultInput)];
}

describe("Edge-Magic Labeling", () => {
    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = mod.pseudocode!.length;
        const referenced = new Set<number>();
        frames().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(VERTICES.length);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("matches the permutation oracle and produces a constant edge sum", () => {
        const expected = oracle();
        expect(expected).not.toBeNull();
        const last = frames().at(-1)!;
        expect(last.meta.edgeMagic).toBe(true);
        const label = new Map(
            String(last.meta.labels)
                .split(", ")
                .map((entry) => entry.split(":") as [string, string])
                .map(([name, value]) => [name, Number(value)]),
        );
        expect(ELEMENTS.map((name) => label.get(name))).toEqual(expected);
        expect([...label.values()].sort((a, b) => a - b)).toEqual(ELEMENTS.map((_, i) => i + 1));
        const sums = EDGES.map(([u, v]) => label.get(u)! + label.get(v)! + label.get(`${u}${v}`)!);
        expect(new Set(sums).size).toBe(1);
        expect(last.meta.magic).toBe(sums[0]);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
