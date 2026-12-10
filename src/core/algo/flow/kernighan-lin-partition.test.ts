import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kernighan-lin-partition";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

type WeightedEdge = [string, string, number];

interface Task {
    vertices: string[];
    edges: WeightedEdge[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function cutOf(a: string[], b: string[], edges: WeightedEdge[]): number {
    const inA = new Set(a);
    const inB = new Set(b);
    let total = 0;
    for (const [u, v, w] of edges) {
        if ((inA.has(u) && inB.has(v)) || (inB.has(u) && inA.has(v))) total += w;
    }
    return total;
}

function parse(partition: string, edges: WeightedEdge[]): { a: string[]; b: string[]; cut: number } {
    const [left, right] = partition.split("|") as [string, string];
    const a = left.split(",").filter(Boolean);
    const b = right.split(",").filter(Boolean);
    return { a, b, cut: cutOf(a, b, edges) };
}

function isSwapLocalOptimum(a: string[], b: string[], edges: WeightedEdge[]): boolean {
    const current = cutOf(a, b, edges);
    for (const u of a) {
        for (const v of b) {
            const nextA = a.filter((x) => x !== u).concat(v);
            const nextB = b.filter((x) => x !== v).concat(u);
            if (cutOf(nextA, nextB, edges) < current) return false;
        }
    }
    return true;
}

function taskFrom(input: Record<string, unknown>): Task {
    return {
        vertices: input.vertices as string[],
        edges: input.edges as WeightedEdge[],
    };
}

describe("Kernighan–Lin Partitioning", () => {
    it("improves the default cut and reaches a swap-local optimum", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const half = Math.floor(task.vertices.length / 2);
        const initial = cutOf(
            task.vertices.slice(0, half),
            task.vertices.slice(half),
            task.edges,
        );
        const final = collect(mod.defaultInput).at(-1) as VisualFrame;
        const parsed = parse(String(final.meta.partition), task.edges);
        expect(Number(final.meta.finalCut)).toBe(parsed.cut);
        expect(parsed.cut).toBeLessThanOrEqual(initial);
        expect(parsed.cut).toBeLessThan(initial);
        expect(isSwapLocalOptimum(parsed.a, parsed.b, task.edges)).toBe(true);
    });

    it("never increases the cut and stays locally optimal on random graphs", () => {
        let seed = 555111;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 15; trial += 1) {
            const n = 4 + 2 * (rand() % 2);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: WeightedEdge[] = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 100 < 50) {
                        edges.push([vertices[i] as string, vertices[j] as string, 1 + (rand() % 5)]);
                    }
                }
            }
            if (edges.length === 0) continue;
            const half = Math.floor(n / 2);
            const initial = cutOf(vertices.slice(0, half), vertices.slice(half), edges);
            const final = collect({ vertices, edges }).at(-1) as VisualFrame;
            const parsed = parse(String(final.meta.partition), edges);
            expect(parsed.cut).toBeLessThanOrEqual(initial);
            expect(isSwapLocalOptimum(parsed.a, parsed.b, edges)).toBe(true);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
