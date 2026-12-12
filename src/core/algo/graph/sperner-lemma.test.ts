/**
 * sperner-lemma.test.ts – Brute-force parity oracle, boundary validity, frame
 * shape, determinism, and termination for Sperner's lemma.
 */

import { describe, expect, it } from "vitest";
import mod from "./sperner-lemma";
import type { VisualFrame } from "@/types";

type Triangulation = { labels: Record<string, number>; triangles: string[][] };

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

/** Independent oracle: list every triangle carrying all three labels. */
function fullTriangles(input: Triangulation): string[] {
    return input.triangles
        .filter((triangle) => {
            const set = new Set(triangle.map((vertex) => input.labels[vertex] ?? 0));
            return set.has(0) && set.has(1) && set.has(2);
        })
        .map((triangle) => triangle.join("-"));
}

/** Independent oracle: a Sperner labeling must respect each boundary side. */
function boundaryIsSperner(
    input: Triangulation,
    sides: Array<{ vertices: Set<string>; allowed: Set<number> }>,
): boolean {
    const counts = new Map<string, number>();
    const pairKey = (a: string, b: string): string => [a, b].sort().join("|");
    for (const triangle of input.triangles) {
        for (let a = 0; a < triangle.length; a += 1) {
            for (let b = a + 1; b < triangle.length; b += 1) {
                const key = pairKey(triangle[a] as string, triangle[b] as string);
                counts.set(key, (counts.get(key) ?? 0) + 1);
            }
        }
    }
    for (const [key, count] of counts) {
        if (count !== 1) continue;
        const [u, v] = key.split("|") as [string, string];
        const side = sides.find((entry) => entry.vertices.has(u) && entry.vertices.has(v));
        if (!side) return false;
        if (!side.allowed.has(input.labels[u] ?? 0) || !side.allowed.has(input.labels[v] ?? 0)) {
            return false;
        }
    }
    return true;
}

const DEFAULT_SIDES = [
    { vertices: new Set(["A", "D", "B"]), allowed: new Set([0, 1]) },
    { vertices: new Set(["B", "E", "C"]), allowed: new Set([1, 2]) },
    { vertices: new Set(["C", "F", "A"]), allowed: new Set([2, 0]) },
];

describe("Sperner's Lemma", () => {
    it("finds one of the fully labeled triangles the brute force finds", () => {
        const input = mod.defaultInput as Triangulation;
        const oracle = fullTriangles(input);
        expect(oracle.length % 2).toBe(1);
        expect(boundaryIsSperner(input, DEFAULT_SIDES)).toBe(true);
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["found"]).toBe(true);
        expect(oracle).toContain(String(last?.["triangle"]));
    });

    it("still lands on a full triangle when the interior labels change", () => {
        const input: Triangulation = {
            labels: { A: 0, B: 1, C: 2, D: 0, E: 1, F: 0 },
            triangles: [
                ["A", "D", "F"],
                ["D", "B", "E"],
                ["F", "E", "C"],
                ["D", "E", "F"],
            ],
        };
        const oracle = fullTriangles(input);
        expect(oracle.length % 2).toBe(1);
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["found"]).toBe(true);
        expect(oracle).toContain(String(last?.["triangle"]));
    });

    it("reports failure when no boundary 0-1 edge exists", () => {
        const frames = [...mod.run({ labels: { A: 0, B: 0, C: 0 }, triangles: [["A", "B", "C"]] })];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["found"]).toBe(false);
    });

    it("references every pseudocode line on the default input", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first.map((frame) => frame.meta))).toBe(
            JSON.stringify(second.map((frame) => frame.meta)),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
