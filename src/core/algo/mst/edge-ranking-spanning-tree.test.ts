/**
 * edge-ranking-spanning-tree.test.ts – Exhaustive labeling oracle for the
 * ranking of each spanning tree, plus frame shape and determinism checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./edge-ranking-spanning-tree";
import type { VisualFrame } from "@/types";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

const input = mod.defaultInput as Task;
const frames = (task: Task = input): VisualFrame[] => [...mod.run(task)];

/** All spanning trees as sorted edge-index lists. */
function spanningTrees(task: Task): number[][] {
    const need = task.vertices.length - 1;
    const out: number[][] = [];
    const chosen: number[] = [];
    const parent = new Map<string, string>();
    const find = (x: string): string => {
        parent.set(x, parent.get(x) ?? x);
        let root = x;
        while ((parent.get(root) as string) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };
    const search = (start: number): void => {
        if (chosen.length === need) {
            parent.clear();
            for (const index of chosen) {
                const edge = task.edges[index] as [string, string, number];
                const ru = find(edge[0]);
                const rv = find(edge[1]);
                if (ru === rv) {
                    return;
                }
                parent.set(ru, rv);
            }
            const root = find(task.vertices[0] as string);
            if (task.vertices.every((v) => find(v) === root)) {
                out.push([...chosen]);
            }
            return;
        }
        for (let index = start; index < task.edges.length; index += 1) {
            chosen.push(index);
            search(index + 1);
            chosen.pop();
        }
    };
    search(0);
    return out;
}

/** Path edge indices between two edges of a tree. */
function pathBetween(task: Task, tree: number[], from: number, to: number): number[] {
    const adjacency = new Map<string, Array<[string, number]>>();
    for (const index of tree) {
        const edge = task.edges[index] as [string, string, number];
        adjacency.set(edge[0], [...(adjacency.get(edge[0]) ?? []), [edge[1], index]]);
        adjacency.set(edge[1], [...(adjacency.get(edge[1]) ?? []), [edge[0], index]]);
    }
    const start = (task.edges[from] as [string, string, number])[0];
    const target = (task.edges[to] as [string, string, number])[0];
    const previous = new Map<string, { vertex: string; edge: number }>();
    previous.set(start, { vertex: start, edge: -1 });
    const queue = [start];
    while (queue.length > 0 && !previous.has(target)) {
        const u = queue.shift() as string;
        for (const [v, index] of adjacency.get(u) ?? []) {
            if (!previous.has(v)) {
                previous.set(v, { vertex: u, edge: index });
                queue.push(v);
            }
        }
    }
    const path: number[] = [];
    let cursor = target;
    while (cursor !== start) {
        const link = previous.get(cursor);
        if (!link) {
            return [];
        }
        if (link.edge >= 0) {
            path.push(link.edge);
        }
        cursor = link.vertex;
    }
    return path;
}

function isValidRanking(task: Task, tree: number[], labels: number[]): boolean {
    for (let i = 0; i < tree.length; i += 1) {
        for (let j = i + 1; j < tree.length; j += 1) {
            if (labels[i] !== labels[j]) {
                continue;
            }
            const path = pathBetween(task, tree, tree[i] as number, tree[j] as number);
            if (!path.some((index) => (labels[tree.indexOf(index)] ?? 0) > (labels[i] as number))) {
                return false;
            }
        }
    }
    return true;
}

/** Smallest ranking by exhaustive labelings of a tree with at most three edges. */
function bruteRank(task: Task, tree: number[]): number {
    const k = tree.length;
    if (k <= 1) {
        return k;
    }
    let best = Infinity;
    const labels = new Array<number>(k).fill(1);
    const enumerate = (position: number): void => {
        if (position === k) {
            if (isValidRanking(task, tree, labels)) {
                best = Math.min(best, Math.max(...labels));
            }
            return;
        }
        for (let label = 1; label <= k; label += 1) {
            labels[position] = label;
            enumerate(position + 1);
        }
    };
    enumerate(0);
    return best;
}

function oracle(task: Task): { rank: number; weight: number; tree: number[] } {
    let best: { rank: number; weight: number; tree: number[] } | null = null;
    for (const tree of spanningTrees(task)) {
        const rank = bruteRank(task, tree);
        const weight = tree.reduce((sum, index) => sum + ((task.edges[index] as [string, string, number])[2] ?? 0), 0);
        if (
            best === null ||
            rank < best.rank ||
            (rank === best.rank && weight < best.weight) ||
            (rank === best.rank && weight === best.weight && tree.join(",") < best.tree.join(","))
        ) {
            best = { rank, weight, tree };
        }
    }
    if (best === null) {
        throw new Error("oracle found no spanning tree");
    }
    return best;
}

describe("Minimum Edge Ranking Spanning Tree", () => {
    const list = frames();
    const last = list[list.length - 1] as VisualFrame;

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("matches the exhaustive labeling oracle", () => {
        const expected = oracle(input);
        expect(Number(last.meta.rank)).toBe(expected.rank);
        expect(Number(last.meta.weight)).toBe(expected.weight);
        expect(last.meta.bestTree).toBe(expected.tree.join(","));
    });

    it("reports a valid ranking for the chosen tree", () => {
        const tree = String(last.meta.bestTree)
            .split(",")
            .filter(Boolean)
            .map(Number);
        const labelByIndex = new Map<number, number>(
            String(last.meta.labels)
                .split(",")
                .filter(Boolean)
                .map((entry) => [Number(entry.split(":")[0]), Number(entry.split(":")[1])]),
        );
        const labelsInTreeOrder = tree.map((index) => labelByIndex.get(index) ?? 0);
        expect(labelsInTreeOrder.length).toBe(tree.length);
        expect(Math.max(...labelsInTreeOrder)).toBe(Number(last.meta.rank));
        expect(isValidRanking(input, tree, labelsInTreeOrder)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(list));
        expect(list.length).toBeGreaterThan(1);
    });
});
