import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hop-constrained-shortest-path";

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
    graph: Record<string, Array<[string, number]>>;
    start: string;
    target: string;
    maxEdges: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every walk with at most K edges. */
function bruteForce(task: Task): number {
    let best = Infinity;
    const walk = (u: string, cost: number, used: number): void => {
        if (u === task.target) best = Math.min(best, cost);
        if (used === task.maxEdges) return;
        for (const [v, w] of task.graph[u] ?? []) {
            walk(v, cost + w, used + 1);
        }
    };
    walk(task.start, 0, 0);
    return best === Infinity ? -1 : best;
}

function taskFrom(input: Record<string, unknown>): Task {
    return {
        graph: input.graph as Task["graph"],
        start: input.start as string,
        target: input.target as string,
        maxEdges: input.maxEdges as number,
    };
}

describe("Hop-Constrained Shortest Path", () => {
    it("matches the walk-enumeration oracle on the default input", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const frames = collect(mod.defaultInput);
        expect(frames.at(-1)?.meta.distance).toBe(bruteForce(task));
        expect(bruteForce(task)).toBe(6);
    });

    it("matches the oracle on random small graphs", () => {
        let seed = 20261210;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 3 + (rand() % 4);
            const ids = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const graph: Record<string, Array<[string, number]>> = {};
            for (const id of ids) graph[id] = [];
            for (const u of ids) {
                for (const v of ids) {
                    if (u !== v && rand() % 100 < 45) {
                        graph[u]?.push([v, 1 + (rand() % 9)]);
                    }
                }
            }
            const task: Task = {
                graph,
                start: ids[0] as string,
                target: ids[n - 1] as string,
                maxEdges: 1 + (rand() % 3),
            };
            const frames = collect(task);
            expect(frames.at(-1)?.meta.distance).toBe(bruteForce(task));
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
