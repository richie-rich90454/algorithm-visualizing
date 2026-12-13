/**
 * yao-mst.test.ts – Independent Kruskal oracle, frame shape, pseudocode
 * coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./yao-mst";

type Edge = [string, string, number];

/** A plain Kruskal reference, written independently of the module. */
function kruskalOracle(vertices: string[], edges: Edge[]): { total: number; count: number } {
    const parent = new Map<string, string>(vertices.map((v) => [v, v]));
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
    let total = 0;
    let count = 0;
    for (const [a, b, w] of [...edges].sort((x, y) => x[2] - y[2])) {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            total += w;
            count += 1;
        }
    }
    return { total, count };
}

function drain(input: unknown): VisualFrame[] {
    const frames: VisualFrame[] = [];
    let guard = 0;
    for (const frame of mod.run(input)) {
        frames.push(frame);
        guard += 1;
        if (guard > 1000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("Yao's MST", () => {
    it("matches the Kruskal oracle on the default graph", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: Edge[] };
        const expected = kruskalOracle(input.vertices, input.edges);
        const final = drain(mod.defaultInput).at(-1)!;
        expect(final.meta.totalWeight).toBe(expected.total);
        expect(final.meta.accepted).toBe(expected.count);
    });

    it("matches the oracle on a second graph with repeated weights", () => {
        const input = {
            vertices: ["a", "b", "c", "d", "e"],
            edges: [
                ["a", "b", 2],
                ["a", "c", 2],
                ["b", "c", 1],
                ["c", "d", 2],
                ["d", "e", 1],
                ["b", "e", 5],
            ] as Edge[],
        };
        const expected = kruskalOracle(input.vertices, input.edges);
        const final = drain(input).at(-1)!;
        expect(final.meta.totalWeight).toBe(expected.total);
        expect(final.meta.accepted).toBe(expected.count);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = drain(mod.defaultInput);
        const used = new Set<number>();
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("graph");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < mod.pseudocode!.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(frames.map((frame) => frame.stepNumber)).toEqual(frames.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = drain(mod.defaultInput);
        const second = drain(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("does not loop forever on a disconnected graph", () => {
        const frames = drain({
            vertices: ["a", "b", "c", "d"],
            edges: [
                ["a", "b", 1],
                ["c", "d", 2],
            ],
        });
        const final = frames.at(-1)!;
        expect(final.meta.accepted).toBe(2);
        expect(final.meta.totalWeight).toBe(3);
    });
});
