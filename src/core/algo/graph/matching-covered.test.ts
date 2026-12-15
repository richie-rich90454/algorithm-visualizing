/**
 * matching-covered.test.ts - Independent pairing oracle, frame shape, and
 * determinism checks for the Matching-Covered Test.
 */

import { describe, expect, it } from "vitest";
import mod from "./matching-covered";

const VERTICES = ["A", "B", "C", "D", "E", "F"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["F", "A"],
];

function key(a: string, b: string): string {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** Independent oracle: enumerate perfect matchings by vertex pairing. */
function oracle(edges: Array<[string, string]>): Set<string> {
    const adjacency = new Map<string, string[]>(VERTICES.map((v) => [v, []]));
    for (const [u, v] of edges) {
        adjacency.get(u)!.push(v);
        adjacency.get(v)!.push(u);
    }
    const covered = new Set<string>();
    const used = new Set<string>();
    const pairs: Array<[string, string]> = [];
    const pair = (): void => {
        const free = VERTICES.filter((v) => !used.has(v));
        if (free.length === 0) {
            for (const [a, b] of pairs) covered.add(key(a, b));
            return;
        }
        const v = free[0]!;
        used.add(v);
        for (const w of adjacency.get(v)!) {
            if (used.has(w)) continue;
            used.add(w);
            pairs.push([v, w]);
            pair();
            pairs.pop();
            used.delete(w);
        }
        used.delete(v);
    };
    pair();
    return covered;
}

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

describe("Matching-Covered Test", () => {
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

    it("matches the pairing oracle on the 6-cycle", () => {
        const covered = oracle(EDGES);
        const last = frames().at(-1)!;
        expect(last.meta.matchingCovered).toBe(covered.size === EDGES.length);
        expect(last.meta.covered).toBe(covered.size);
    });

    it("detects a graph that is not matching-covered", () => {
        const withChord: Array<[string, string]> = [...EDGES, ["A", "C"]];
        const covered = oracle(withChord);
        const last = frames({ vertices: VERTICES, edges: withChord }).at(-1)!;
        expect(last.meta.matchingCovered).toBe(false);
        expect(last.meta.covered).toBe(covered.size);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
