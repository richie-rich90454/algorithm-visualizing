import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import treeMetricDimension from "./tree-metric-dimension";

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

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...treeMetricDimension.run(input)];
}

function adjacency(task: Task): Map<string, string[]> {
    const adj = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null && adj.has(parent)) {
            adj.get(id)?.push(parent);
            adj.get(parent)?.push(id);
        }
    }
    return adj;
}

function distances(adj: Map<string, string[]>, source: string): Map<string, number> {
    const dist = new Map<string, number>([[source, 0]]);
    const queue = [source];
    for (let i = 0; i < queue.length; i += 1) {
        const u = queue[i] as string;
        for (const v of adj.get(u) ?? []) {
            if (!dist.has(v)) {
                dist.set(v, (dist.get(u) ?? 0) + 1);
                queue.push(v);
            }
        }
    }
    return dist;
}

/** Independent oracle: smallest landmark set whose distance vectors are unique. */
function reference(task: Task): number {
    const adj = adjacency(task);
    const n = task.ids.length;
    if (n <= 1) return 0;
    const table = new Map(task.ids.map((id) => [id, distances(adj, id)]));
    const resolves = (mask: number): boolean => {
        const landmarks = task.ids.filter((_, i) => (mask & (1 << i)) !== 0);
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                const a = task.ids[i] as string;
                const b = task.ids[j] as string;
                const same = landmarks.every(
                    (l) => (table.get(a)?.get(l) ?? 0) === (table.get(b)?.get(l) ?? 0),
                );
                if (same) return false;
            }
        }
        return true;
    };
    for (let size = 1; size < n; size += 1) {
        for (let mask = 1; mask < 1 << n; mask += 1) {
            let bits = 0;
            for (let m = mask; m > 0; m &= m - 1) bits += 1;
            if (bits === size && resolves(mask)) return size;
        }
    }
    return n - 1;
}

const path = (n: number): Task => {
    const ids = Array.from({ length: n }, (_, i) => String(i));
    const parentMap: Record<string, string | null> = { "0": null };
    for (let i = 1; i < n; i += 1) parentMap[String(i)] = String(i - 1);
    return { parentMap, ids };
};

const star = (leaves: number): Task => {
    const ids = ["c", ...Array.from({ length: leaves }, (_, i) => `l${i}`)];
    const parentMap: Record<string, string | null> = { c: null };
    for (let i = 0; i < leaves; i += 1) parentMap[`l${i}`] = "c";
    return { parentMap, ids };
};

describe("Tree Metric Dimension", () => {
    it("matches the brute-force resolving-set oracle on random trees", () => {
        let seed = 424242;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 2 + (rand() % 7);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) parentMap[String(i)] = String(rand() % i);
            const task: Task = { parentMap, ids };
            const last = collect(task).at(-1);
            expect(last?.meta.metricDimension).toBe(reference(task));
        }
    });

    it("matches the closed forms for paths and stars", () => {
        for (let n = 2; n <= 8; n += 1) {
            expect(collect(path(n)).at(-1)?.meta.metricDimension).toBe(1);
            expect(reference(path(n))).toBe(1);
        }
        for (let k = 2; k <= 6; k += 1) {
            expect(collect(star(k)).at(-1)?.meta.metricDimension).toBe(k - 1);
            expect(reference(star(k))).toBe(k - 1);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(treeMetricDimension.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(treeMetricDimension.pseudocode!.length);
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
        expect(lines.size).toBe(treeMetricDimension.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(treeMetricDimension.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(treeMetricDimension.defaultInput)));
    });
});
