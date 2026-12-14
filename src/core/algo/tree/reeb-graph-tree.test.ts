import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./reeb-graph-tree";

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
    values: Record<string, number>;
}

const TASK = mod.defaultInput as Task;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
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

/** Independent classification: a vertex is critical unless it has exactly one lower and one higher neighbor. */
function oracleCritical(task: Task): Set<string> {
    const adj = adjacency(task);
    const less = (a: string, b: string): boolean =>
        task.values[a]! < task.values[b]! ||
        (task.values[a]! === task.values[b]! && task.ids.indexOf(a) < task.ids.indexOf(b));
    const out = new Set<string>();
    for (const id of task.ids) {
        let lower = 0;
        let higher = 0;
        for (const w of adj.get(id) ?? []) {
            if (less(w, id)) lower += 1;
            else higher += 1;
        }
        if (!(lower === 1 && higher === 1)) out.add(id);
    }
    return out;
}

function oracleTreeCrossings(task: Task, t: number): number {
    let count = 0;
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent === null) continue;
        const lo = Math.min(task.values[id]!, task.values[parent]!);
        const hi = Math.max(task.values[id]!, task.values[parent]!);
        if (lo < t && t < hi) count += 1;
    }
    return count;
}

function checkProfile(task: Task, frames: VisualFrame[]): void {
    const meta = frames.at(-1)?.meta;
    const reebNodes = meta?.["reebNodes"] as string[];
    const reebEdges = (meta?.["reebEdges"] as string[]).filter((edge) => {
        const [a, b] = edge.split("-");
        return a !== b;
    });
    expect(new Set(reebNodes)).toEqual(oracleCritical(task));

    // The Reeb graph must be a tree on the critical vertices.
    expect(reebEdges.length).toBe(Math.max(0, reebNodes.length - 1));
    const adjacencyMap = new Map(reebNodes.map((id) => [id, [] as string[]]));
    for (const edge of reebEdges) {
        const [a, b] = edge.split("-") as [string, string];
        adjacencyMap.get(a)?.push(b);
        adjacencyMap.get(b)?.push(a);
    }
    const seen = new Set([reebNodes[0] as string]);
    const stack = [reebNodes[0] as string];
    while (stack.length > 0) {
        const u = stack.pop() as string;
        for (const v of adjacencyMap.get(u) ?? []) {
            if (!seen.has(v)) {
                seen.add(v);
                stack.push(v);
            }
        }
    }
    expect(seen.size).toBe(reebNodes.length);

    // The width profile of the Reeb graph matches the number of crossing tree edges.
    const levels = [...new Set(Object.values(task.values))].sort((a, b) => a - b);
    for (let i = 0; i + 1 < levels.length; i += 1) {
        const t = ((levels[i] as number) + (levels[i + 1] as number)) / 2;
        let reebCrossings = 0;
        for (const edge of reebEdges) {
            const [a, b] = edge.split("-") as [string, string];
            const lo = Math.min(task.values[a]!, task.values[b]!);
            const hi = Math.max(task.values[a]!, task.values[b]!);
            if (lo < t && t < hi) reebCrossings += 1;
        }
        expect(reebCrossings).toBe(oracleTreeCrossings(task, t));
    }
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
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
}

const path = (values: number[]): Task => ({
    parentMap: Object.fromEntries(values.map((_, i) => [String(i), i === 0 ? null : String(i - 1)])),
    ids: values.map((_, i) => String(i)),
    values: Object.fromEntries(values.map((v, i) => [String(i), v])),
});

const star = (center: number, leaves: number[]): Task => ({
    parentMap: { c: null, ...Object.fromEntries(leaves.map((_, i) => [`l${i}`, "c"])) },
    ids: ["c", ...leaves.map((_, i) => `l${i}`)],
    values: { c: center, ...Object.fromEntries(leaves.map((v, i) => [`l${i}`, v])) },
});

describe("Reeb Graph of a Tree", () => {
    it("matches the crossing profile and critical set on the default tree", () => {
        const frames = collect(TASK);
        checkFrames(frames);
        checkProfile(TASK, frames);
    });

    it("matches the oracle on a monotone zigzag path", () => {
        const task = path([0, 2, 1, 3]);
        const frames = collect(task);
        checkFrames(frames);
        checkProfile(task, frames);
        expect(frames.at(-1)?.meta["reebEdges"]).toEqual(["0-1", "1-2", "2-3"]);
    });

    it("matches the oracle on stars with a high and a low center", () => {
        for (const task of [star(5, [0, 1, 2, 3]), star(0, [3, 4, 5, 6])]) {
            const frames = collect(task);
            checkFrames(frames);
            checkProfile(task, frames);
        }
    });

    it("references every pseudocode line", () => {
        const lines = new Set(collect(TASK).map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(TASK);
        expect(first.length).toBeLessThan(300);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(TASK)));
    });
});
