import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pareto-bicriteria-shortest-path";

interface Task {
    graph: Record<string, Array<[string, number, number]>>;
    start: string;
    target: string;
}

/** Independent oracle: enumerate simple paths and keep the nondominated (time, cost) pairs. */
function oracle(task: Task): Array<[number, number]> {
    const frontier: Array<[number, number]> = [];
    const dominates = (a: [number, number], b: [number, number]): boolean =>
        a[0] <= b[0] && a[1] <= b[1];
    const visit = (u: string, t: number, c: number, seen: Set<string>): void => {
        if (u === task.target) {
            const label: [number, number] = [t, c];
            if (!frontier.some((x) => dominates(x, label))) {
                for (let i = frontier.length - 1; i >= 0; i -= 1) {
                    if (dominates(label, frontier[i] as [number, number])) frontier.splice(i, 1);
                }
                frontier.push(label);
            }
        }
        for (const [v, dt, dc] of task.graph[u] ?? []) {
            if (seen.has(v)) continue;
            seen.add(v);
            visit(v, t + dt, c + dc, seen);
            seen.delete(v);
        }
    };
    visit(task.start, 0, 0, new Set([task.start]));
    return frontier.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function collect(task: Task): VisualFrame[] {
    return [...mod.run(task)];
}

function parseLabels(text: string): Array<[number, number]> {
    const matches = text.match(/\((\d+),(\d+)\)/g) ?? [];
    return matches
        .map((m) => {
            const [t, c] = m.slice(1, -1).split(",").map(Number);
            return [t, c] as [number, number];
        })
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Pareto Bicriteria Shortest Path", () => {
    it("matches the brute-force Pareto frontier on the default graph", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        checkFrames(frames);
        const final = frames[frames.length - 1] as VisualFrame;
        expect(parseLabels(String(final.meta["frontierLabels"]))).toEqual(oracle(task));
    });

    it("re-propagates a label improved after its vertex was processed", () => {
        const task: Task = {
            graph: {
                A: [
                    ["B", 10, 0],
                    ["C", 5, 0],
                ],
                B: [["D", 1, 0]],
                C: [
                    ["B", 1, 0],
                    ["D", 100, 0],
                ],
                D: [],
            },
            start: "A",
            target: "D",
        };
        const frames = collect(task);
        checkFrames(frames);
        const final = frames[frames.length - 1] as VisualFrame;
        expect(parseLabels(String(final.meta["frontierLabels"]))).toEqual([[7, 0]]);
        expect(oracle(task)).toEqual([[7, 0]]);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput as Task);
        const second = collect(mod.defaultInput as Task);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
