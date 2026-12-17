import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./circle-graph-recognition";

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
    ids: string[];
    edges: Array<[string, string]>;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Independent oracle: exhaustively enumerate double occurrence words with one
 * occurrence of the first vertex pinned at slot zero (rotation symmetry), then
 * compare the full crossing graph at each leaf. No incremental pruning is used.
 */
function oracleIsCircle(task: Task): boolean {
    const n = task.ids.length;
    const index = new Map(task.ids.map((id, i) => [id, i]));
    const adj = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of task.edges) {
        const u = index.get(a);
        const v = index.get(b);
        if (u !== undefined && v !== undefined && u !== v) {
            adj[u]?.add(v);
            adj[v]?.add(u);
        }
    }
    const counts = new Array<number>(n).fill(0);
    const pos: number[][] = Array.from({ length: n }, () => []);
    counts[0] = 1;
    pos[0]?.push(0);

    const check = (): boolean => {
        for (let a = 0; a < n; a += 1) {
            for (let b = a + 1; b < n; b += 1) {
                const [a1, a2] = pos[a] as [number, number];
                const [b1, b2] = pos[b] as [number, number];
                const cross = (b1 > a1 && b1 < a2) !== (b2 > a1 && b2 < a2);
                if (cross !== (adj[a]?.has(b) ?? false)) {
                    return false;
                }
            }
        }
        return true;
    };

    const rec = (slot: number): boolean => {
        if (slot === 2 * n) {
            return check();
        }
        for (let label = 0; label < n; label += 1) {
            if ((counts[label] as number) >= 2) {
                continue;
            }
            counts[label] = (counts[label] as number) + 1;
            pos[label]?.push(slot);
            if (rec(slot + 1)) {
                return true;
            }
            pos[label]?.pop();
            counts[label] = (counts[label] as number) - 1;
        }
        return false;
    };
    return rec(1);
}

/** Independent certificate check: the reported word really realizes the graph. */
function checkCertificate(task: Task, frames: VisualFrame[]): void {
    const word = String(frames.at(-1)?.meta["word"] ?? "");
    const tokens = word.length === 0 ? [] : word.split(" ");
    expect(tokens.length).toBe(task.ids.length * 2);
    const positions = new Map<string, number[]>();
    tokens.forEach((label, i) => {
        const list = positions.get(label) ?? [];
        list.push(i);
        positions.set(label, list);
    });
    for (const id of task.ids) {
        expect(positions.get(id)?.length).toBe(2);
    }
    const adjacency = new Set(task.edges.map(([a, b]) => [a, b].sort().join("|")));
    for (let i = 0; i < task.ids.length; i += 1) {
        for (let j = i + 1; j < task.ids.length; j += 1) {
            const a = positions.get(task.ids[i]) as [number, number];
            const b = positions.get(task.ids[j]) as [number, number];
            const cross = (b[0] > a[0] && b[0] < a[1]) !== (b[1] > a[0] && b[1] < a[1]);
            expect(cross).toBe(adjacency.has([task.ids[i], task.ids[j]].sort().join("|")));
        }
    }
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("graph");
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

describe("Circle Graph Recognition", () => {
    it("finds a chord diagram for the default path and the certificate checks out", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(oracleIsCircle(mod.defaultInput as Task)).toBe(true);
        expect(frames.at(-1)?.meta["found"]).toBe(true);
        checkCertificate(mod.defaultInput as Task, frames);
    });

    it("accepts a 6-vertex circle graph that the oracle also accepts", () => {
        const task: Task = {
            ids: ["0", "1", "2", "3", "4", "5"],
            edges: [
                ["0", "3"],
                ["0", "4"],
                ["0", "5"],
                ["1", "3"],
                ["1", "4"],
                ["1", "5"],
                ["2", "3"],
                ["2", "4"],
                ["2", "5"],
            ],
        };
        expect(oracleIsCircle(task)).toBe(true);
        const frames = collect(task);
        checkFrames(frames);
        expect(frames.at(-1)?.meta["found"]).toBe(true);
        checkCertificate(task, frames);
    });

    it("rejects the 5-wheel, which has no chord diagram", () => {
        const wheel: Task = {
            ids: ["0", "1", "2", "3", "4", "5"],
            edges: [
                ["0", "1"],
                ["0", "2"],
                ["0", "3"],
                ["0", "4"],
                ["0", "5"],
                ["1", "2"],
                ["2", "3"],
                ["3", "4"],
                ["4", "5"],
                ["5", "1"],
            ],
        };
        expect(oracleIsCircle(wheel)).toBe(false);
        const frames = collect(wheel);
        checkFrames(frames);
        expect(frames.at(-1)?.meta["found"]).toBe(false);
        expect(frames.at(-1)?.meta["word"]).toBe("");
    });

    it("references every pseudocode line", () => {
        const lines = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(300);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
