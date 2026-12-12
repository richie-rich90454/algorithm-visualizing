import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import seriesParallel from "./series-parallel-recognition";

function collect(input: unknown): VisualFrame[] {
    return [...seriesParallel.run(input)];
}

function accepted(input: unknown): boolean {
    return collect(input).at(-1)?.meta.seriesParallel === true;
}

/** Brute force K4 minor: partition vertices into four connected, pairwise adjacent sets. */
function hasK4Minor(adjacency: Record<string, string[]>): boolean {
    const vertices = Object.keys(adjacency);
    if (vertices.length < 4) {
        return false;
    }
    const neighbor = (u: string): string[] => adjacency[u] ?? [];
    const assign = new Array<number>(vertices.length).fill(0);

    const check = (): boolean => {
        const branch: string[][] = [[], [], [], []];
        vertices.forEach((vertex, index) => {
            branch[assign[index] as number]?.push(vertex);
        });
        if (branch.some((part) => part.length === 0)) {
            return false;
        }
        for (const part of branch) {
            const inside = new Set(part);
            const queue = [part[0] as string];
            const seen = new Set<string>(queue);
            while (queue.length > 0) {
                const u = queue.shift() as string;
                for (const v of neighbor(u)) {
                    if (inside.has(v) && !seen.has(v)) {
                        seen.add(v);
                        queue.push(v);
                    }
                }
            }
            if (seen.size !== part.length) {
                return false;
            }
        }
        for (let a = 0; a < 4; a += 1) {
            for (let b = a + 1; b < 4; b += 1) {
                let joined = false;
                for (const u of branch[a] as string[]) {
                    for (const v of branch[b] as string[]) {
                        if (neighbor(u).includes(v)) {
                            joined = true;
                        }
                    }
                }
                if (!joined) {
                    return false;
                }
            }
        }
        return true;
    };

    const search = (index: number): boolean => {
        if (index === vertices.length) {
            return check();
        }
        for (let color = 0; color < 4; color += 1) {
            assign[index] = color;
            if (search(index + 1)) {
                return true;
            }
        }
        return false;
    };

    return search(0);
}

function symmetric(ids: string[], edges: Array<[string, string]>): Record<string, string[]> {
    const adjacency: Record<string, string[]> = Object.fromEntries(ids.map((id) => [id, []]));
    for (const [u, v] of edges) {
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }
    return adjacency;
}

describe("Series-Parallel Recognition", () => {
    it("matches the K4-minor oracle on random graphs", () => {
        let seed = 20261212;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const n = 1 + (rand() % 7);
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
            expect(accepted({ graph: adjacency })).toBe(!hasK4Minor(adjacency));
        }
    });

    it("agrees with the oracle on named families", () => {
        const k4 = symmetric(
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
        const k33 = symmetric(
            ["a", "b", "c", "x", "y", "z"],
            [
                ["a", "x"],
                ["a", "y"],
                ["a", "z"],
                ["b", "x"],
                ["b", "y"],
                ["b", "z"],
                ["c", "x"],
                ["c", "y"],
                ["c", "z"],
            ],
        );
        const k23 = symmetric(
            ["a", "b", "x", "y", "z"],
            [
                ["a", "x"],
                ["a", "y"],
                ["a", "z"],
                ["b", "x"],
                ["b", "y"],
                ["b", "z"],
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
        const diamond = symmetric(
            ["a", "b", "c", "d"],
            [
                ["a", "b"],
                ["a", "c"],
                ["a", "d"],
                ["b", "c"],
                ["b", "d"],
            ],
        );

        for (const bad of [k4, k33]) {
            expect(accepted({ graph: bad })).toBe(false);
            expect(hasK4Minor(bad)).toBe(true);
        }
        for (const good of [k23, cycle5, diamond]) {
            expect(accepted({ graph: good })).toBe(true);
            expect(hasK4Minor(good)).toBe(false);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(seriesParallel.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(seriesParallel.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(seriesParallel.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(seriesParallel.defaultInput);
        expect(first.length).toBeLessThan(100);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(seriesParallel.defaultInput)));
    });
});
