/**
 * satplan.test.ts – Oracle, shape, termination and determinism checks for
 * SATPlan against breadth-first search over the same state space.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./satplan";

interface Action {
    name: string;
    pre: string[];
    add: string[];
    del: string[];
}

interface Task {
    facts: string[];
    init: string[];
    goal: string[];
    actions: Action[];
    maxHorizon: number;
}

const DEFAULT_TASK = mod.defaultInput as Task;

/** Independent oracle: breadth-first search for the shortest plan length. */
function bfs(task: Task): number {
    if (task.goal.every((fact) => task.init.includes(fact))) return 0;
    const key = (state: string[]): string => [...state].sort().join("|");
    const dist = new Map<string, number>([[key(task.init), 0]]);
    const queue: string[][] = [[...task.init]];
    while (queue.length > 0) {
        const state = queue.shift() as string[];
        const d = dist.get(key(state)) as number;
        for (const action of task.actions) {
            if (!action.pre.every((fact) => state.includes(fact))) continue;
            const next = state.filter((fact) => !action.del.includes(fact));
            for (const add of action.add) if (!next.includes(add)) next.push(add);
            const k = key(next);
            if (dist.has(k)) continue;
            if (task.goal.every((fact) => next.includes(fact))) return d + 1;
            dist.set(k, d + 1);
            queue.push(next);
        }
    }
    return -1;
}

/** Apply a decoded plan and confirm it is legal and reaches the goal. */
function planValid(task: Task, plan: string[]): boolean {
    let state = [...task.init];
    for (const name of plan) {
        const action = task.actions.find((candidate) => candidate.name === name);
        if (!action) return false;
        if (!action.pre.every((fact) => state.includes(fact))) return false;
        state = state.filter((fact) => !action.del.includes(fact));
        for (const add of action.add) if (!state.includes(add)) state.push(add);
    }
    return task.goal.every((fact) => state.includes(fact));
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("grid");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("SATPlan", () => {
    it("emits well-formed frames and terminates with a plan", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(8);
        checkShape(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta["solved"]).toBe(true);
    });

    it("matches a breadth-first oracle and returns valid shortest plans", () => {
        const tasks: Task[] = [
            DEFAULT_TASK,
            {
                facts: ["p", "q"],
                init: ["p"],
                goal: ["p"],
                actions: [{ name: "noop", pre: ["p"], add: ["q"], del: [] }],
                maxHorizon: 2,
            },
            {
                facts: ["a", "b", "c", "d"],
                init: ["a"],
                goal: ["d"],
                actions: [
                    { name: "a-b", pre: ["a"], add: ["b"], del: ["a"] },
                    { name: "b-c", pre: ["b"], add: ["c"], del: ["b"] },
                    { name: "c-d", pre: ["c"], add: ["d"], del: ["c"] },
                ],
                maxHorizon: 5,
            },
            {
                facts: ["x", "y"],
                init: ["x"],
                goal: ["y"],
                actions: [{ name: "stay", pre: ["x"], add: ["x"], del: [] }],
                maxHorizon: 2,
            },
        ];
        for (const task of tasks) {
            const oracle = bfs(task);
            const frames = collect(task);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["shortest"], JSON.stringify(task)).toBe(oracle);
            const plan = last.meta["plan"] as string[];
            if (oracle >= 0) {
                expect(last.meta["solved"]).toBe(true);
                expect(plan).toHaveLength(oracle);
                expect(planValid(task, plan)).toBe(true);
            } else {
                expect(last.meta["solved"]).toBe(false);
            }
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ ...DEFAULT_TASK, maxHorizon: 2 }))).toBe(
            JSON.stringify(collect({ ...DEFAULT_TASK, maxHorizon: 2 })),
        );
    });
});
