/** dfs-without-backtracking.test.ts - Independent committed-path oracle, frame shape, termination. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dfs-without-backtracking";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent committed walk: never revisit, never back up. */
function reference(
    graph: Record<string, string[]>,
    start: string,
    goal: string,
): { path: string[]; reached: boolean } {
    const seen = new Set<string>([start]);
    const path = [start];
    while (path.length > 0 && path[path.length - 1] !== goal) {
        const top = path[path.length - 1] as string;
        const candidate = (graph[top] ?? []).find((neighbor) => !seen.has(neighbor));
        if (candidate === undefined) break;
        seen.add(candidate);
        path.push(candidate);
    }
    return { path, reached: path[path.length - 1] === goal };
}

describe("DFS Without Backtracking", () => {
    it("matches the committed-path oracle on the default graph", () => {
        const task = mod.defaultInput as {
            graph: Record<string, string[]>;
            start: string;
            goal: string;
        };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const expected = reference(task.graph, task.start, task.goal);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["path"]).toBe(expected.path.join("->"));
        expect(meta?.["reached"]).toBe(expected.reached);
        expect(expected.reached).toBe(false);
    });

    it("finds a goal that lies on the committed path", () => {
        const input = {
            graph: { A: ["B", "C"], B: ["D"], C: ["E"], D: [], E: [] },
            start: "A",
            goal: "D",
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["reached"]).toBe(true);
        expect(meta?.["path"]).toBe("A->B->D");
    });

    it("is deterministic for the same input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
