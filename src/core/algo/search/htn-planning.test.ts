/**
 * htn-planning.test.ts – Property tests for HTN Planning.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { solveHtn, type HtnProblem } from "./htn-planning";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Independent check: is this primitive action sequence a valid HTN derivation? */
function validDerivation(problem: HtnProblem, plan: string[]): boolean {
    const goal = new Set(problem.goal);
    const failed = new Set<string>();
    const visit = (state: Set<string>, tasks: string[], index: number): boolean => {
        if (index > plan.length) return false;
        if (tasks.length === 0) {
            return index === plan.length && [...goal].every((fact) => state.has(fact));
        }
        const key = `${[...state].sort().join(",")}|${tasks.join(",")}|${index}`;
        if (failed.has(key)) return false;
        const task = tasks[0] as string;
        const rest = tasks.slice(1);
        const operator = problem.operators[task];
        if (operator) {
            if (plan[index] !== task || !operator.pre.every((fact) => state.has(fact))) {
                failed.add(key);
                return false;
            }
            const next = new Set(state);
            for (const fact of operator.del) next.delete(fact);
            for (const fact of operator.add) next.add(fact);
            if (visit(next, rest, index + 1)) return true;
            failed.add(key);
            return false;
        }
        for (const method of problem.methods[task] ?? []) {
            if (!method.pre.every((fact) => state.has(fact))) continue;
            if (visit(state, [...method.subtasks, ...rest], index)) return true;
        }
        failed.add(key);
        return false;
    };
    return visit(new Set(problem.init), [...problem.tasks], 0);
}

/** Independent oracle: breadth-first search for the shortest primitive plan. */
function shortestPlan(problem: HtnProblem): number | null {
    const goal = new Set(problem.goal);
    const start = { state: new Set(problem.init), tasks: [...problem.tasks], depth: 0 };
    const queue = [start];
    const seen = new Set<string>();
    while (queue.length > 0) {
        const node = queue.shift() as typeof start;
        if (node.tasks.length === 0) {
            if ([...goal].every((fact) => node.state.has(fact))) return node.depth;
            continue;
        }
        if (node.depth > 12) continue;
        const task = node.tasks[0] as string;
        const rest = node.tasks.slice(1);
        const operator = problem.operators[task];
        const successors: Array<{ state: Set<string>; tasks: string[]; depth: number }> = [];
        if (operator) {
            if (operator.pre.every((fact) => node.state.has(fact))) {
                const next = new Set(node.state);
                for (const fact of operator.del) next.delete(fact);
                for (const fact of operator.add) next.add(fact);
                successors.push({ state: next, tasks: rest, depth: node.depth + 1 });
            }
        } else {
            for (const method of problem.methods[task] ?? []) {
                if (!method.pre.every((fact) => node.state.has(fact))) continue;
                const tasks = [...method.subtasks, ...rest];
                if (tasks.length <= 30)
                    successors.push({ state: node.state, tasks, depth: node.depth });
            }
        }
        for (const successor of successors) {
            const key = `${[...successor.state].sort().join(",")}|${successor.tasks.join(",")}`;
            if (seen.has(key)) continue;
            seen.add(key);
            queue.push(successor);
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
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
    });
}

describe("HTN Planning", () => {
    it("solves the default domain with a valid derivation", () => {
        const problem = mod.defaultInput as HtnProblem;
        const solution = solveHtn(problem);
        expect(solution.plan).not.toBeNull();
        expect(solution.plan).toEqual(["get-key", "unlock", "open", "pack", "drive", "drop"]);
        expect(validDerivation(problem, solution.plan as string[])).toBe(true);
    });

    it("matches breadth-first solvability on seeded random domains", () => {
        const rng = mulberry32(1337);
        const facts = ["a", "b", "c"];
        for (let trial = 0; trial < 25; trial += 1) {
            const operators: HtnProblem["operators"] = {};
            const operatorCount = 1 + Math.floor(rng() * 3);
            for (let index = 0; index < operatorCount; index += 1) {
                const pre = facts.filter(() => rng() < 0.4);
                const add = facts.filter(() => rng() < 0.45);
                if (add.length === 0) add.push(facts[Math.floor(rng() * facts.length)] as string);
                const del = facts.filter((fact) => !add.includes(fact) && rng() < 0.2);
                operators[`op${index}`] = { pre, add, del };
            }
            const methods: HtnProblem["methods"] = {
                root: [
                    { name: "m-op", pre: [], subtasks: Object.keys(operators) },
                    { name: "m-nested", pre: [], subtasks: ["root"] },
                ],
            };
            const problem: HtnProblem = {
                init: facts.filter(() => rng() < 0.5),
                goal: [facts[Math.floor(rng() * facts.length)] as string],
                tasks: ["root"],
                operators,
                methods,
            };
            const solution = solveHtn(problem);
            const shortest = shortestPlan(problem);
            if (shortest !== null) {
                expect(solution.plan, `trial ${trial} should be solvable`).not.toBeNull();
            }
            if (solution.plan !== null) {
                expect(
                    validDerivation(problem, solution.plan),
                    `trial ${trial} plan must be valid`,
                ).toBe(true);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber as number));
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(500);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});
