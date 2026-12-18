/**
 * rtdp-search.test.ts – Property tests for Real-Time Dynamic Programming.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { solveRtdp, type MdpAction, type MdpProblem } from "./rtdp-search";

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

/** Independent oracle: synchronous value iteration to a tight tolerance. */
function valueIteration(problem: MdpProblem): number[] {
    const n = problem.stateNames.length;
    let values = new Array<number>(n).fill(0);
    for (let iteration = 0; iteration < 10000; iteration += 1) {
        const next = [...values];
        let delta = 0;
        for (let state = 0; state < n; state += 1) {
            if (state === problem.goal) {
                next[state] = 0;
                continue;
            }
            const actions = problem.actions[state] ?? [];
            if (actions.length === 0) continue;
            let best = Number.POSITIVE_INFINITY;
            for (const action of actions) {
                const q = action.outcomes.reduce(
                    (sum, outcome) =>
                        sum +
                        outcome.probability * (outcome.cost + (values[outcome.state] as number)),
                    0,
                );
                if (q < best) best = q;
            }
            next[state] = best;
            delta = Math.max(delta, Math.abs(best - (values[state] as number)));
        }
        values = next;
        if (delta < 1e-12) break;
    }
    return values;
}

function policyReachesGoal(problem: MdpProblem, policy: number[]): boolean {
    const seen = new Set<number>([problem.start]);
    const queue = [problem.start];
    let reachesGoal = false;
    while (queue.length > 0) {
        const state = queue.shift() as number;
        if (state === problem.goal) {
            reachesGoal = true;
            continue;
        }
        const actionIndex = policy[state] as number;
        if (actionIndex < 0) return false;
        const action = (problem.actions[state] as MdpAction[])[actionIndex] as MdpAction;
        for (const outcome of action.outcomes) {
            if (seen.has(outcome.state)) continue;
            seen.add(outcome.state);
            queue.push(outcome.state);
        }
    }
    return reachesGoal;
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

describe("Real-Time Dynamic Programming", () => {
    it("converges to the optimal values of the default MDP", () => {
        const problem = mod.defaultInput as MdpProblem;
        const solution = solveRtdp(problem);
        const reference = valueIteration(problem);
        expect(solution.converged).toBe(true);
        solution.values.forEach((value, state) => {
            expect(value, `state ${state}`).toBeCloseTo(reference[state] as number, 6);
        });
        expect(solution.values[problem.start]).toBeCloseTo(2, 6);
        expect(policyReachesGoal(problem, solution.policy)).toBe(true);
    });

    it("never exceeds the optimal values and matches when converged on seeded MDPs", () => {
        const rng = mulberry32(24680);
        for (let trial = 0; trial < 15; trial += 1) {
            const n = 4;
            const goal = n - 1;
            const actions: MdpAction[][] = [];
            for (let state = 0; state < goal; state += 1) {
                const actionCount = 1 + Math.floor(rng() * 2);
                const list: MdpAction[] = [];
                for (let index = 0; index < actionCount; index += 1) {
                    const progress = 0.5 + rng() * 0.5;
                    const target = state + 1 + Math.floor(rng() * (goal - state));
                    const outcomes = [
                        { state: target, probability: progress, cost: 1 + Math.floor(rng() * 5) },
                    ];
                    const remaining = 1 - progress;
                    if (remaining > 1e-9) {
                        outcomes.push({
                            state: Math.floor(rng() * n),
                            probability: remaining,
                            cost: 1 + Math.floor(rng() * 5),
                        });
                    }
                    list.push({ name: `a${index}`, outcomes });
                }
                actions.push(list);
            }
            actions.push([]);
            const problem: MdpProblem = {
                stateNames: ["s0", "s1", "s2", "goal"],
                actions,
                start: 0,
                goal,
                heuristic: new Array(n).fill(0),
                trials: 3000,
                seed: trial + 1,
            };
            const solution = solveRtdp(problem);
            const reference = valueIteration(problem);
            solution.values.forEach((value, state) => {
                expect(
                    value,
                    `trial ${trial} state ${state} must not exceed optimum`,
                ).toBeLessThanOrEqual((reference[state] as number) + 1e-6);
            });
            if (solution.converged) {
                solution.values.forEach((value, state) => {
                    expect(value, `trial ${trial} state ${state}`).toBeCloseTo(
                        reference[state] as number,
                        6,
                    );
                });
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
        expect(first.length).toBeLessThan(1000);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});
