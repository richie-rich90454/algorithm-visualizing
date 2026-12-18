import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./resource-constrained-shortest-path";

interface Task {
    graph: Record<string, Array<[string, number, number]>>;
    start: string;
    target: string;
    budget: number;
}

/** Independent oracle: enumerate simple paths within the fuel budget. */
function oracle(task: Task): number {
    let best = Infinity;
    const walk = (u: string, fuel: number, cost: number, seen: Set<string>): void => {
        if (u === task.target) {
            best = Math.min(best, cost);
            return;
        }
        for (const [v, c, q] of task.graph[u] ?? []) {
            if (seen.has(v) || fuel + q > task.budget) continue;
            seen.add(v);
            walk(v, fuel + q, cost + c, seen);
            seen.delete(v);
        }
    };
    walk(task.start, 0, 0, new Set([task.start]));
    return best === Infinity ? -1 : best;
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

describe("Resource Constrained Shortest Path", () => {
    it("matches the exhaustive-path oracle on the default input", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        expect(Number(frames[frames.length - 1]?.meta["cost"])).toBe(oracle(task));
    });

    it("propagates zero-fuel edges inside one fuel layer", () => {
        const task: Task = {
            graph: {
                A: [["C", 10, 0]],
                B: [["D", 1, 0]],
                C: [["B", 1, 0]],
                D: [],
            },
            start: "A",
            target: "D",
            budget: 0,
        };
        const frames = collect(task);
        expect(Number(frames[frames.length - 1]?.meta["cost"])).toBe(oracle(task));
        expect(oracle(task)).toBe(12);
    });

    it("terminates and is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
