/**
 * token-sliding-puzzle.test.ts - Independent configuration-graph BFS,
 * solution replay, unreachable case, frame shape, coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./token-sliding-puzzle";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function neighborsOf(adjacency: Adj): number[][] {
    const vs = verticesOf(adjacency);
    const index = new Map(vs.map((v, i) => [v, i]));
    return vs.map((v) =>
        (adjacency[v] ?? [])
            .map((w) => index.get(w))
            .filter((x): x is number => x !== undefined)
            .sort((a, b) => a - b),
    );
}

function shortestSlide(start: number[], goal: number[], adjacency: Adj): number | null {
    const neighbors = neighborsOf(adjacency);
    const startKey = start.join(",");
    const goalKey = goal.join(",");
    const queue: Array<{ key: string; config: number[]; distance: number }> = [
        { key: startKey, config: start, distance: 0 },
    ];
    const seen = new Set<string>([startKey]);
    while (queue.length > 0) {
        const { key, config, distance } = queue.shift()!;
        if (key === goalKey) return distance;
        const hole = config.indexOf(0);
        for (const next of neighbors[hole] ?? []) {
            const child = [...config];
            child[hole] = child[next] ?? 0;
            child[next] = 0;
            const childKey = child.join(",");
            if (seen.has(childKey)) continue;
            seen.add(childKey);
            queue.push({ key: childKey, config: child, distance: distance + 1 });
        }
    }
    return null;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function replay(start: number[], solution: string, adjacency: Adj): number[] {
    const vs = verticesOf(adjacency);
    const index = new Map(vs.map((v, i) => [v, i]));
    const config = [...start];
    for (const move of solution.split(",").filter(Boolean)) {
        const [fromLabel, toLabel] = move.split(">");
        const from = index.get(fromLabel ?? "");
        const to = index.get(toLabel ?? "");
        if (from === undefined || to === undefined) throw new Error(`bad move ${move}`);
        const token = config[from] ?? 0;
        config[from] = config[to] ?? 0;
        config[to] = token;
    }
    return config;
}

describe("Token Sliding on a Graph", () => {
    it("finds a shortest solution matching an independent BFS", () => {
        const cases: Array<{ graph: Adj; start: number[]; goal: number[] }> = [
            {
                graph: (mod.defaultInput as { graph: Adj }).graph,
                start: (mod.defaultInput as { start: number[] }).start,
                goal: (mod.defaultInput as { goal: number[] }).goal,
            },
            {
                graph: { A: ["B", "C"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["B", "C"] },
                start: [1, 0, 3, 2],
                goal: [3, 2, 0, 1],
            },
        ];
        for (const { graph, start, goal } of cases) {
            const frames = collect({ graph, start, goal });
            checkFrames(frames);
            const meta = frames.at(-1)!.meta;
            const expected = shortestSlide(start, goal, graph);
            if (expected === null) {
                expect(meta["solved"]).toBe(false);
            } else {
                expect(meta["solved"]).toBe(true);
                expect(Number(meta["depth"])).toBe(expected);
                expect(replay(start, String(meta["solution"]), graph)).toEqual(goal);
            }
        }
    });

    it("reports an unreachable goal on a path", () => {
        const graph: Adj = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] };
        const frames = collect({ graph, start: [1, 2, 3, 0], goal: [0, 3, 2, 1] });
        checkFrames(frames);
        expect(frames.at(-1)?.meta["solved"]).toBe(false);
        expect(shortestSlide([1, 2, 3, 0], [0, 3, 2, 1], graph)).toBeNull();
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
