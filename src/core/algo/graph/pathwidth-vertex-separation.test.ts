import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import pathwidth from "./pathwidth-vertex-separation";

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

function collect(input: unknown): VisualFrame[] {
    return [...pathwidth.run(input)];
}

function graph(labels: string[], pairs: Array<[string, string]>): Record<string, string[]> {
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) {
        adjacency[label] = [];
    }
    for (const [a, b] of pairs) {
        adjacency[a]?.push(b);
        adjacency[b]?.push(a);
    }
    return adjacency;
}

/** Brute force: try every ordering and keep the smallest vertex separation. */
function reference(adjacency: Record<string, string[]>): number {
    const labels = Object.keys(adjacency);
    const n = labels.length;
    if (n === 0) {
        return 0;
    }
    const index = new Map(labels.map((label, i) => [label, i]));
    const neighbors = labels.map((label) =>
        (adjacency[label] ?? []).map((other) => index.get(other) ?? -1),
    );
    let best = Number.POSITIVE_INFINITY;
    const used = new Array<boolean>(n).fill(false);
    const order: number[] = [];
    const separation = (): number => {
        const placed = new Set(order);
        let worst = 0;
        for (let cut = 1; cut <= order.length; cut += 1) {
            const prefix = new Set(order.slice(0, cut));
            let open = 0;
            for (const v of prefix) {
                if ((neighbors[v] ?? []).some((w) => !prefix.has(w))) {
                    open += 1;
                }
            }
            worst = Math.max(worst, open);
        }
        void placed;
        return worst;
    };
    const recurse = (): void => {
        if (order.length === n) {
            best = Math.min(best, separation());
            return;
        }
        for (let v = 0; v < n; v += 1) {
            if (used[v]) {
                continue;
            }
            used[v] = true;
            order.push(v);
            recurse();
            order.pop();
            used[v] = false;
        }
    };
    recurse();
    return best;
}

describe("Pathwidth (Vertex Separation)", () => {
    it("matches brute force on random small graphs", () => {
        let seed = 13579;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 10; trial += 1) {
            const n = 2 + (rand() % 5);
            const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const pairs: Array<[string, string]> = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 3 === 0) {
                        pairs.push([labels[i] as string, labels[j] as string]);
                    }
                }
            }
            const adjacency = graph(labels, pairs);
            const frames = collect({ graph: adjacency });
            expect(frames.at(-1)?.meta.pathwidth).toBe(reference(adjacency));
        }
    });

    it("handles paths, cycles, and complete graphs", () => {
        const n = 6;
        const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
        const path: Array<[string, string]> = [];
        for (let i = 0; i + 1 < n; i += 1) {
            path.push([labels[i] as string, labels[i + 1] as string]);
        }
        const cycle = [...path, [labels[n - 1] as string, labels[0] as string] as [string, string]];
        const clique: Array<[string, string]> = [];
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                clique.push([labels[i] as string, labels[j] as string]);
            }
        }
        expect(collect({ graph: graph(labels, path) }).at(-1)?.meta.pathwidth).toBe(1);
        expect(collect({ graph: graph(labels, cycle) }).at(-1)?.meta.pathwidth).toBe(2);
        expect(collect({ graph: graph(labels, clique) }).at(-1)?.meta.pathwidth).toBe(n - 1);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(pathwidth.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(pathwidth.pseudocode!.length);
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
        expect(lines.size).toBe(pathwidth.pseudocode!.length);
    });

    it("refuses inputs above the vertex cap", () => {
        const labels = Array.from({ length: 17 }, (_, i) => `v${i}`);
        const adjacency: Record<string, string[]> = {};
        for (const label of labels) adjacency[label] = [];
        const frames = collect({ graph: adjacency });
        expect(frames.length).toBe(1);
        expect(frames[0]?.meta.capped).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(pathwidth.defaultInput);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(pathwidth.defaultInput)));
    });
});
