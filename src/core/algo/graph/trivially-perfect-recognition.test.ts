import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import triviallyPerfect from "./trivially-perfect-recognition";

function collect(input: unknown): VisualFrame[] {
    return [...triviallyPerfect.run(input)];
}

function accepted(input: unknown): boolean {
    return collect(input).at(-1)?.meta.accepted === true;
}

/** Brute force: a graph is trivially perfect iff it has no induced P4 or C4. */
function reference(adjacency: Record<string, string[]>): boolean {
    const vertices = Object.keys(adjacency);
    const adjacent = (u: string, v: string): boolean =>
        (adjacency[u] ?? []).includes(v) && (adjacency[v] ?? []).includes(u);

    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            for (let k = j + 1; k < vertices.length; k += 1) {
                for (let l = k + 1; l < vertices.length; l += 1) {
                    const subset = [vertices[i], vertices[j], vertices[k], vertices[l]] as string[];
                    let edges = 0;
                    const degree = [0, 0, 0, 0];
                    for (let a = 0; a < 4; a += 1) {
                        for (let b = a + 1; b < 4; b += 1) {
                            if (adjacent(subset[a] as string, subset[b] as string)) {
                                edges += 1;
                                degree[a] += 1;
                                degree[b] += 1;
                            }
                        }
                    }
                    const sorted = [...degree].sort((x, y) => x - y);
                    const isP4 = edges === 3 && sorted.join(",") === "1,1,2,2";
                    const isC4 = edges === 4 && sorted.join(",") === "2,2,2,2";
                    if (isP4 || isC4) {
                        return false;
                    }
                }
            }
        }
    }
    return true;
}

function symmetric(ids: string[], edges: Array<[string, string]>): Record<string, string[]> {
    const adjacency: Record<string, string[]> = Object.fromEntries(ids.map((id) => [id, []]));
    for (const [u, v] of edges) {
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }
    return adjacency;
}

describe("Trivially Perfect Recognition", () => {
    it("matches the forbidden-subgraph oracle on random graphs", () => {
        let seed = 20261212;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const n = 1 + (rand() % 6);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const edges: Array<[string, string]> = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 3 === 0) {
                        edges.push([ids[i] as string, ids[j] as string]);
                    }
                }
            }
            const adjacency = symmetric(ids, edges);
            expect(accepted({ graph: adjacency })).toBe(reference(adjacency));
        }
    });

    it("agrees with the oracle on named families", () => {
        const complete = symmetric(
            ["a", "b", "c", "d"],
            [
                ["a", "b"],
                ["a", "c"],
                ["a", "d"],
                ["b", "c"],
                ["b", "d"],
                ["c", "d"],
            ],
        );
        const edgeless = symmetric(["a", "b", "c"], []);
        const star = symmetric(
            ["a", "b", "c", "d"],
            [
                ["a", "b"],
                ["a", "c"],
                ["a", "d"],
            ],
        );
        const path4 = symmetric(
            ["a", "b", "c", "d"],
            [
                ["a", "b"],
                ["b", "c"],
                ["c", "d"],
            ],
        );
        const cycle4 = symmetric(
            ["a", "b", "c", "d"],
            [
                ["a", "b"],
                ["b", "c"],
                ["c", "d"],
                ["d", "a"],
            ],
        );
        const cycle5 = symmetric(
            ["a", "b", "c", "d", "e"],
            [
                ["a", "b"],
                ["b", "c"],
                ["c", "d"],
                ["d", "e"],
                ["e", "a"],
            ],
        );
        for (const good of [complete, edgeless, star]) {
            expect(accepted({ graph: good })).toBe(true);
            expect(reference(good)).toBe(true);
        }
        for (const bad of [path4, cycle4, cycle5]) {
            expect(accepted({ graph: bad })).toBe(false);
            expect(reference(bad)).toBe(false);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(triviallyPerfect.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(triviallyPerfect.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(triviallyPerfect.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(triviallyPerfect.defaultInput);
        expect(first.length).toBeLessThan(100);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(triviallyPerfect.defaultInput)));
    });
});
