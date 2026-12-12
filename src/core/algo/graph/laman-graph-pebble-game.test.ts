import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import pebbleGame from "./laman-graph-pebble-game";

function collect(input: unknown): VisualFrame[] {
    return [...pebbleGame.run(input)];
}

function rankAndRigid(input: unknown): { rank: number; rigid: boolean } {
    const frames = collect(input);
    return {
        rank: Number(frames.at(-1)?.meta.accepted ?? 0),
        rigid: frames.at(-1)?.meta.rigid === true,
    };
}

/** Independent matroid-rank oracle: largest edge subset satisfying Laman sparsity. */
function rankOracle(adjacency: Record<string, string[]>): number {
    const vertices = Object.keys(adjacency);
    const n = vertices.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const edges: Array<[number, number]> = [];
    const seen = new Set<string>();
    for (const [u, targets] of Object.entries(adjacency)) {
        for (const v of targets) {
            if (u === v) {
                continue;
            }
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            edges.push([index.get(u) as number, index.get(v) as number]);
        }
    }

    const sparse = (mask: number): boolean => {
        for (let subset = 1; subset < 1 << n; subset += 1) {
            let size = 0;
            for (let v = 0; v < n; v += 1) {
                if ((subset >> v) & 1) {
                    size += 1;
                }
            }
            if (size < 2) {
                continue;
            }
            let count = 0;
            edges.forEach(([a, b], e) => {
                if (
                    ((mask >> e) & 1) === 1 &&
                    ((subset >> a) & 1) === 1 &&
                    ((subset >> b) & 1) === 1
                ) {
                    count += 1;
                }
            });
            if (count > 2 * size - 3) {
                return false;
            }
        }
        return true;
    };

    let best = 0;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        let size = 0;
        for (let e = 0; e < edges.length; e += 1) {
            if ((mask >> e) & 1) {
                size += 1;
            }
        }
        if (size > best && sparse(mask)) {
            best = size;
        }
    }
    return best;
}

function symmetric(ids: string[], edges: Array<[string, string]>): Record<string, string[]> {
    const adjacency: Record<string, string[]> = Object.fromEntries(ids.map((id) => [id, []]));
    for (const [u, v] of edges) {
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }
    return adjacency;
}

describe("Laman Pebble Game", () => {
    it("matches the matroid-rank oracle on random graphs", () => {
        let seed = 20261212;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const n = 2 + (rand() % 5);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const edges: Array<[string, string]> = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 2 === 0) {
                        edges.push([ids[i] as string, ids[j] as string]);
                    }
                }
            }
            const adjacency = symmetric(ids, edges);
            const rank = rankOracle(adjacency);
            const result = rankAndRigid({ graph: adjacency });
            expect(result.rank).toBe(rank);
            expect(result.rigid).toBe(rank === Math.max(0, 2 * n - 3));
        }
    });

    it("reports the expected rank on named families", () => {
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
        const tree = symmetric(
            ["a", "b", "c", "d"],
            [
                ["a", "b"],
                ["b", "c"],
                ["c", "d"],
            ],
        );
        const triangleTail = symmetric(
            ["a", "b", "c", "d"],
            [
                ["a", "b"],
                ["b", "c"],
                ["c", "a"],
                ["c", "d"],
            ],
        );
        const k5 = symmetric(
            ["a", "b", "c", "d", "e"],
            [
                ["a", "b"],
                ["a", "c"],
                ["a", "d"],
                ["a", "e"],
                ["b", "c"],
                ["b", "d"],
                ["b", "e"],
                ["c", "d"],
                ["c", "e"],
                ["d", "e"],
            ],
        );

        expect(rankAndRigid({ graph: k4 })).toEqual({ rank: 5, rigid: true });
        expect(rankAndRigid({ graph: tree })).toEqual({ rank: 3, rigid: false });
        expect(rankAndRigid({ graph: triangleTail })).toEqual({ rank: 4, rigid: false });
        expect(rankAndRigid({ graph: k5 })).toEqual({ rank: 7, rigid: true });
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(pebbleGame.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(pebbleGame.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(pebbleGame.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(pebbleGame.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(pebbleGame.defaultInput)));
    });
});
