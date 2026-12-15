/**
 * prime-labeling.test.ts - Independent lexicographic-permutation oracle,
 * frame shape, and determinism checks for Prime Labeling.
 */

import { describe, expect, it } from "vitest";
import mod from "./prime-labeling";

const VERTICES = ["A", "B", "C", "D", "E", "F"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["F", "A"],
    ["A", "D"],
    ["B", "F"],
];

function gcd(a: number, b: number): number {
    return b === 0 ? a : gcd(b, a % b);
}

/** Independent oracle: lexicographically first valid permutation, or null. */
function oracle(): number[] | null {
    const values = VERTICES.map((_, i) => i + 1);
    const permute = (rest: number[], prefix: number[]): number[] | null => {
        if (rest.length === 0) {
            const labels = new Map(VERTICES.map((v, i) => [v, prefix[i]!]));
            for (const [u, v] of EDGES) {
                if (gcd(labels.get(u)!, labels.get(v)!) !== 1) return null;
            }
            return [...prefix];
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

describe("Prime Labeling", () => {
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

    it("matches the lexicographic oracle and every edge is coprime", () => {
        const last = frames().at(-1)!;
        expect(last.meta.prime).toBe(oracle() !== null);
        const labels = new Map(
            String(last.meta.labels)
                .split(", ")
                .map((entry) => entry.split(":") as [string, string])
                .map(([v, c]) => [v, Number(c)]),
        );
        expect([...labels.values()].sort((a, b) => a - b)).toEqual(VERTICES.map((_, i) => i + 1));
        for (const [u, v] of EDGES) expect(gcd(labels.get(u)!, labels.get(v)!)).toBe(1);
        expect(VERTICES.map((v) => labels.get(v))).toEqual(oracle());
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
