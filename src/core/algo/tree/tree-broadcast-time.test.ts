import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import broadcast from "./tree-broadcast-time";

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    root: string;
}

function collect(input: unknown): VisualFrame[] {
    return [...broadcast.run(input)];
}

/** Exact minimum broadcast time by breadth-first search over informed sets. */
function exact(task: Task): number {
    const index = new Map(task.ids.map((id, i) => [id, i]));
    const n = task.ids.length;
    const adjacency = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            adjacency.get(parent)?.push(id);
            adjacency.get(id)?.push(parent);
        }
    }

    const full = (1 << n) - 1;
    const start = 1 << (index.get(task.root) ?? 0);
    let frontier = new Set<number>([start]);
    const seen = new Set<number>([start]);
    let rounds = 0;

    while (frontier.size > 0) {
        if (frontier.has(full)) {
            return rounds;
        }
        const next = new Set<number>();
        for (const mask of frontier) {
            const pairs: Array<[number, number]> = [];
            for (const id of task.ids) {
                const u = index.get(id) as number;
                if (((mask >> u) & 1) === 0) {
                    continue;
                }
                for (const neighbor of adjacency.get(id) ?? []) {
                    const v = index.get(neighbor) as number;
                    if (((mask >> v) & 1) === 0) {
                        pairs.push([u, v]);
                    }
                }
            }
            const addMatchings = (
                at: number,
                usedFrom: number,
                usedTo: number,
                added: number,
            ): void => {
                next.add(mask | added);
                for (let i = at; i < pairs.length; i += 1) {
                    const [u, v] = pairs[i] as [number, number];
                    if (((usedFrom >> u) & 1) === 1 || ((usedTo >> v) & 1) === 1) {
                        continue;
                    }
                    addMatchings(i + 1, usedFrom | (1 << u), usedTo | (1 << v), added | (1 << v));
                }
            };
            addMatchings(0, 0, 0, 0);
        }
        for (const mask of next) {
            seen.add(mask);
        }
        frontier = next;
        rounds += 1;
    }
    return rounds;
}

const path = (n: number): Task => {
    const ids = Array.from({ length: n }, (_, i) => String(i));
    const parentMap: Record<string, string | null> = { "0": null };
    for (let i = 1; i < n; i += 1) {
        parentMap[String(i)] = String(i - 1);
    }
    return { parentMap, ids, root: "0" };
};

const star = (leaves: number): Task => {
    const ids = ["c", ...Array.from({ length: leaves }, (_, i) => `l${i}`)];
    const parentMap: Record<string, string | null> = { c: null };
    for (let i = 0; i < leaves; i += 1) {
        parentMap[`l${i}`] = "c";
    }
    return { parentMap, ids, root: "c" };
};

describe("Tree Broadcast Time", () => {
    it("matches the exact search on the default tree", () => {
        const task = broadcast.defaultInput as Task;
        expect(collect(task).at(-1)?.meta.rounds).toBe(exact(task));
    });

    it("matches the exact search on random small trees", () => {
        let seed = 20261212;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 1 + (rand() % 7);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
            }
            const task: Task = { parentMap, ids, root: "0" };
            expect(collect(task).at(-1)?.meta.rounds).toBe(exact(task));
        }
    });

    it("matches the closed forms for paths and stars", () => {
        for (let n = 1; n <= 8; n += 1) {
            expect(collect(path(n)).at(-1)?.meta.rounds).toBe(n - 1);
        }
        for (let leaves = 0; leaves <= 6; leaves += 1) {
            expect(collect(star(leaves)).at(-1)?.meta.rounds).toBe(leaves);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(broadcast.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(broadcast.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(broadcast.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(broadcast.defaultInput);
        expect(first.length).toBeLessThan(100);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(broadcast.defaultInput)));
    });
});
