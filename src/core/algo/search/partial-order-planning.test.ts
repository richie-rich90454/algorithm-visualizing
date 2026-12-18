/**
 * partial-order-planning.test.ts – Property tests for Partial-Order Planning.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { solvePartialOrder, type PopProblem } from "./partial-order-planning";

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

function execute(problem: PopProblem, plan: string[]): boolean {
    const state = new Set(problem.init);
    for (const name of plan) {
        const action = problem.actions.find((candidate) => candidate.name === name);
        if (!action || !action.pre.every((fact) => state.has(fact))) return false;
        for (const fact of action.del) state.delete(fact);
        for (const fact of action.add) state.add(fact);
    }
    return problem.goal.every((fact) => state.has(fact));
}

/** Independent oracle: forward breadth-first search for plan existence. */
function solvable(problem: PopProblem): boolean {
    const goal = new Set(problem.goal);
    const key = (state: Set<string>): string => [...state].sort().join("|");
    const start = new Set(problem.init);
    const queue = [start];
    const seen = new Set<string>([key(start)]);
    while (queue.length > 0) {
        const state = queue.shift() as Set<string>;
        if ([...goal].every((fact) => state.has(fact))) return true;
        if (seen.size > 500) continue;
        for (const action of problem.actions) {
            if (!action.pre.every((fact) => state.has(fact))) continue;
            const next = new Set(state);
            for (const fact of action.del) next.delete(fact);
            for (const fact of action.add) next.add(fact);
            const nextKey = key(next);
            if (seen.has(nextKey)) continue;
            seen.add(nextKey);
            queue.push(next);
        }
    }
    return false;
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

describe("Partial-Order Planning", () => {
    it("produces an executable plan for the default problem", () => {
        const problem = mod.defaultInput as PopProblem;
        const solution = solvePartialOrder(problem);
        expect(solution.plan).not.toBeNull();
        expect(execute(problem, solution.plan as string[])).toBe(true);
    });

    it("agrees with forward search on seeded random problems", () => {
        const rng = mulberry32(90210);
        const facts = ["a", "b", "c"];
        for (let trial = 0; trial < 25; trial += 1) {
            const actionCount = 2 + Math.floor(rng() * 3);
            const actions = Array.from({ length: actionCount }, (_, index) => {
                const pre = facts.filter(() => rng() < 0.35);
                const add = facts.filter(() => rng() < 0.4);
                if (add.length === 0) add.push(facts[Math.floor(rng() * facts.length)] as string);
                const del = facts.filter((fact) => !add.includes(fact) && rng() < 0.2);
                return { name: `a${index}`, pre, add, del };
            });
            const initSet = new Set<string>();
            for (const fact of facts) if (rng() < 0.5) initSet.add(fact);
            const goal = facts.filter(() => rng() < 0.3);
            if (goal.length === 0) goal.push(facts[Math.floor(rng() * facts.length)] as string);
            const problem: PopProblem = { init: [...initSet], goal, actions };

            const solution = solvePartialOrder(problem);
            const exists = solvable(problem);
            if (exists) {
                expect(solution.plan, `trial ${trial} should be solvable`).not.toBeNull();
            }
            if (solution.plan !== null) {
                expect(execute(problem, solution.plan), `trial ${trial} plan must execute`).toBe(
                    true,
                );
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

    it("reports an undecided result when the search budget is exhausted", () => {
        const facts = Array.from({ length: 12 }, (_, i) => `f${i}`);
        const actions = [
            ...facts.flatMap((fact) => [
                { name: `mk1-${fact}`, pre: [], add: [fact], del: [] },
                { name: `mk2-${fact}`, pre: [], add: [fact], del: [] },
            ]),
            { name: "killer", pre: [], add: [], del: [...facts] },
        ];
        const solution = solvePartialOrder({ init: [], goal: [...facts, "zzz"], actions });
        expect(solution.plan).toBeNull();
        expect(solution.events[solution.events.length - 1]).toMatchObject({
            kind: "fail",
            capped: true,
        });
    });
});
