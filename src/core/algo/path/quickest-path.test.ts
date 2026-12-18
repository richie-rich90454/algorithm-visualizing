import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./quickest-path";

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
    graph: Record<string, Array<[string, number, number]>>;
    start: string;
    target: string;
    message: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every simple path and evaluate its time. */
function bruteForce(task: Task): number {
    let best = task.start === task.target ? 0 : Infinity;
    const visited = new Set<string>([task.start]);
    const walk = (u: string, length: number, bottleneck: number): void => {
        if (u === task.target && bottleneck < Infinity) {
            best = Math.min(best, length + task.message / bottleneck);
        }
        for (const [v, len, cap] of task.graph[u] ?? []) {
            if (visited.has(v)) continue;
            visited.add(v);
            walk(v, length + len, Math.min(bottleneck, cap));
            visited.delete(v);
        }
    };
    walk(task.start, 0, Infinity);
    return best === Infinity ? -1 : best;
}

function taskFrom(input: Record<string, unknown>): Task {
    return {
        graph: input.graph as Task["graph"],
        start: input.start as string,
        target: input.target as string,
        message: input.message as number,
    };
}

describe("Quickest Path", () => {
    it("matches the simple-path oracle on the default input", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const frames = collect(mod.defaultInput);
        expect(Number(frames.at(-1)?.meta.distance)).toBeCloseTo(bruteForce(task), 9);
        expect(bruteForce(task)).toBeCloseTo(4 + 8 / 3, 9);
    });

    it("returns zero time when start equals target", () => {
        const input = { ...(mod.defaultInput as Record<string, unknown>), start: "A", target: "A" };
        const frames = collect(input);
        expect(Number(frames.at(-1)?.meta.distance)).toBe(bruteForce(taskFrom(input)));
    });

    it("matches the oracle on random small graphs", () => {
        let seed = 77123;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 3 + (rand() % 3);
            const ids = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const graph: Record<string, Array<[string, number, number]>> = {};
            for (const id of ids) graph[id] = [];
            for (const u of ids) {
                for (const v of ids) {
                    if (u !== v && rand() % 100 < 40) {
                        graph[u]?.push([v, 1 + (rand() % 6), 1 + (rand() % 5)]);
                    }
                }
            }
            const task: Task = {
                graph,
                start: ids[0] as string,
                target: ids[n - 1] as string,
                message: 1 + (rand() % 9),
            };
            const frames = collect(task);
            const got = Number(frames.at(-1)?.meta.distance);
            const want = bruteForce(task);
            if (want < 0) expect(got).toBe(-1);
            else expect(got).toBeCloseTo(want, 9);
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
