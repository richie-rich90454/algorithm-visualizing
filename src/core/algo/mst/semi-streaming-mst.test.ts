/**
 * semi-streaming-mst.test.ts - Independent Kruskal oracle, spanning-tree
 * validity, buffer-size variants, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./semi-streaming-mst";

type Edge = [string, string, number];

function oracle(vertices: string[], edges: Edge[]): number {
    const parent = new Map(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };
    let weight = 0;
    for (const [a, b, w] of [...edges].sort((p, q) => p[2] - q[2])) {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            weight += w;
        }
    }
    return weight;
}

function finalFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

describe("Semi-Streaming MST", () => {
    const input = mod.defaultInput as { edges: Edge[]; vertices: string[]; k: number };

    it("converges to the exact minimum spanning weight", () => {
        const last = finalFrame(input);
        expect(last.meta["forestWeight"] as number).toBe(oracle(input.vertices, input.edges));
    });

    it("returns a spanning tree with one fewer edge than vertices", () => {
        const last = finalFrame(input);
        const tree = last.edges.filter((edge) => edge.state === "sorted");
        expect(tree).toHaveLength(input.vertices.length - 1);
        const parent = new Map(input.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while (parent.get(root) !== root) {
                root = parent.get(root) as string;
            }
            return root;
        };
        for (const edge of tree) {
            const a = edge.sourceId.replace("node-", "");
            const b = edge.targetId.replace("node-", "");
            const ra = find(a);
            const rb = find(b);
            expect(ra).not.toBe(rb);
            parent.set(ra, rb);
        }
        expect(new Set(input.vertices.map(find)).size).toBe(1);
    });

    it("reaches the same optimum for every buffer size", () => {
        const expected = oracle(input.vertices, input.edges);
        for (const k of [1, 2, 3]) {
            const last = finalFrame({ ...input, k });
            expect(last.meta["forestWeight"] as number).toBe(expected);
        }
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
