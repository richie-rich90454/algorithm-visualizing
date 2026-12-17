/**
 * fast-forward-planning.test.ts – Validates the plan and compares with BFS.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./fast-forward-planning";

interface Action {
    name: string;
    pre: string[];
    add: string[];
    del: string[];
}

interface Task {
    init: string[];
    goal: string[];
    actions: Action[];
    maxExpansions?: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function key(state: Set<string>): string {
    return [...state].sort().join("|");
}

function apply(state: Set<string>, action: Action): Set<string> {
    const next = new Set(state);
    for (const fact of action.del) next.delete(fact);
    for (const fact of action.add) next.add(fact);
    return next;
}

function optimalLength(task: Task): number {
    const start = new Set(task.init);
    if (task.goal.every((fact) => start.has(fact))) return 0;
    const seen = new Set([key(start)]);
    let frontier: Set<string>[] = [start];
    for (let depth = 1; depth <= 20; depth += 1) {
        const nextFrontier: Set<string>[] = [];
        for (const state of frontier) {
            for (const action of task.actions) {
                if (!action.pre.every((fact) => state.has(fact))) continue;
                const next = apply(state, action);
                const nextKey = key(next);
                if (seen.has(nextKey)) continue;
                if (task.goal.every((fact) => next.has(fact))) return depth;
                seen.add(nextKey);
                nextFrontier.push(next);
            }
        }
        frontier = nextFrontier;
    }
    return Number.POSITIVE_INFINITY;
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("tree");
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.entities.length).toBeGreaterThan(0);
        for (const entity of frame.entities) expect(entity.type).toBe("node");
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    }
}

describe("Fast-Forward Heuristic Planning", () => {
    it("returns a valid plan and an admissible heuristic on the default", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames, true);
        const task = mod.defaultInput as Task;
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.found).toBe(true);
        const plan = String(last.meta.plan) === "" ? [] : String(last.meta.plan).split(",");

        const state = new Set(task.init);
        for (const name of plan) {
            const action = task.actions.find((candidate) => candidate.name === name);
            expect(action).toBeDefined();
            expect((action as Action).pre.every((fact) => state.has(fact))).toBe(true);
            const next = apply(state, action as Action);
            state.clear();
            for (const fact of next) state.add(fact);
        }
        expect(task.goal.every((fact) => state.has(fact))).toBe(true);

        const optimal = optimalLength(task);
        expect(plan.length).toBeGreaterThanOrEqual(optimal);
        expect(Number(last.meta.hStart)).toBeLessThanOrEqual(optimal);
    });

    it("reports failure when the goal is unreachable", () => {
        const frames = collect({
            init: ["at(A)"],
            goal: ["at(Z)"],
            actions: [{ name: "move-A-B", pre: ["at(A)"], add: ["at(B)"], del: ["at(A)"] }],
        });
        checkFrames(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.found).toBe(false);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });
});
