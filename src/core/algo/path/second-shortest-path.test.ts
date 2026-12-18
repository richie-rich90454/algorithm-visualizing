import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./second-shortest-path";

type WAdj = Record<string, Array<[string, number]>>;

interface Task {
    graph: WAdj;
    start: string;
    target: string;
}

/** Independent oracle: enumerate simple paths and take the second smallest cost. */
function oracle(task: Task): number {
    const costs: number[] = [];
    const walk = (u: string, cost: number, seen: Set<string>): void => {
        if (u === task.target) {
            costs.push(cost);
            return;
        }
        for (const [v, w] of task.graph[u] ?? []) {
            if (seen.has(v)) continue;
            seen.add(v);
            walk(v, cost + w, seen);
            seen.delete(v);
        }
    };
    walk(task.start, 0, new Set([task.start]));
    costs.sort((a, b) => a - b);
    return costs.length > 1 ? (costs[1] as number) : -1;
}

function collect(input: unknown): VisualFrame[] {
    const frames = [...mod.run(input)];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    return frames;
}

describe("Second Shortest Path", () => {
    it("matches the exhaustive path oracle on the default input", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        expect(Number(frames[frames.length - 1]?.meta["second"])).toBe(oracle(task));
    });

    it("matches the oracle when the runner-up ties the shortest path", () => {
        const task: Task = {
            graph: {
                A: [
                    ["B", 1],
                    ["C", 1],
                ],
                B: [["D", 1]],
                C: [["D", 1]],
                D: [],
            },
            start: "A",
            target: "D",
        };
        const frames = collect(task);
        expect(Number(frames[frames.length - 1]?.meta["second"])).toBe(oracle(task));
        expect(oracle(task)).toBe(2);
    });

    it("terminates and is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
