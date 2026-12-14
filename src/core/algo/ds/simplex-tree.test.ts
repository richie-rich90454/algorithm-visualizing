/**
 * simplex-tree.test.ts - Independent face-enumeration oracle, closed-complex
 * membership, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./simplex-tree";

interface SimplexInput {
    vertices: number[];
    filtration: number;
}

/** Independent enumeration of every non-empty face of every input simplex. */
function oracle(simplices: SimplexInput[]): {
    keys: Set<string>;
    counts: number[];
    euler: number;
} {
    const keys = new Set<string>();
    for (const { vertices } of simplices) {
        const n = vertices.length;
        for (let mask = 1; mask < 1 << n; mask += 1) {
            const face: number[] = [];
            for (let bit = 0; bit < n; bit += 1) {
                if (mask & (1 << bit)) {
                    face.push(vertices[bit] as number);
                }
            }
            face.sort((a, b) => a - b);
            keys.add(face.join(","));
        }
    }
    const counts: number[] = [];
    for (const key of keys) {
        const dimension = key.split(",").length - 1;
        counts[dimension] = (counts[dimension] ?? 0) + 1;
    }
    const euler = counts.reduce(
        (sum, count, dimension) => sum + (dimension % 2 === 0 ? count : -count),
        0,
    );
    return { keys, counts, euler };
}

describe("Simplex Tree", () => {
    const input = mod.defaultInput as { simplices: SimplexInput[] };

    it("stores exactly the closed set of faces", () => {
        const expected = oracle(input.simplices);
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        expect(last.entities.length - 1).toBe(expected.keys.size);
        expect(last.meta["counts"]).toEqual(expected.counts);
        expect(last.meta["euler"]).toBe(expected.euler);
        for (const entity of last.entities) {
            if (entity.id === "s-root") {
                continue;
            }
            expect(expected.keys.has(String(entity.metadata["simplex"]))).toBe(true);
        }
    });

    it("keeps filtration values monotone along every trie path", () => {
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        const byId = new Map(last.entities.map((entity) => [entity.id, entity]));
        for (const edge of last.edges) {
            const parent = byId.get(edge.sourceId);
            const child = byId.get(edge.targetId);
            expect(parent).toBeDefined();
            expect(child).toBeDefined();
            expect(Number(child?.metadata["filtration"])).toBeGreaterThanOrEqual(
                Number(parent?.metadata["filtration"]),
            );
        }
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
