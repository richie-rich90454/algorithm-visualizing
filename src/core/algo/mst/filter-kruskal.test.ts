/**
 * filter-kruskal.test.ts - Independent Kruskal oracle, spanning-tree
 * validity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./filter-kruskal";

type Edge = [string, string, number];

/** Independent plain Kruskal reference implementation. */
function oracle(vertices: string[], edges: Edge[]): { weight: number; count: number } {
    const parent = new Map(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        while (parent.get(x) !== root) {
            const next = parent.get(x) as string;
            parent.set(x, root);
            x = next;
        }
        return root;
    };
    let weight = 0;
    let count = 0;
    for (const [a, b, w] of [...edges].sort((p, q) => p[2] - q[2])) {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            weight += w;
            count += 1;
        }
    }
    return { weight, count };
}

describe("Filter-Kruskal", () => {
    const input = mod.defaultInput as { edges: Edge[]; vertices: string[] };

    it("finds the same minimum spanning weight as plain Kruskal", () => {
        const expected = oracle(input.vertices, input.edges);
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        expect(last.meta["totalWeight"] as number).toBe(expected.weight);
        expect(last.meta["accepted"] as number).toBe(input.vertices.length - 1);
    });

    it("accepts exactly the edges that connect all vertices", () => {
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        const accepted = last.edges.filter((edge) => edge.state === "sorted");
        expect(accepted).toHaveLength(input.vertices.length - 1);
        const parent = new Map(input.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while (parent.get(root) !== root) {
                root = parent.get(root) as string;
            }
            return root;
        };
        for (const edge of accepted) {
            const a = edge.sourceId.replace("node-", "");
            const b = edge.targetId.replace("node-", "");
            const ra = find(a);
            const rb = find(b);
            expect(ra).not.toBe(rb);
            parent.set(ra, rb);
        }
        expect(new Set(input.vertices.map(find)).size).toBe(1);
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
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
