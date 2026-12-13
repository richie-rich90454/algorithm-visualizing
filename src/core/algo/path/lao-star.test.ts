/**
 * lao-star.test.ts – Oracle checks against full value iteration.
 *
 * The oracle solves the same MDP exactly with Bellman sweeps over every state,
 * so it shares no envelope or policy logic with the module.
 */

import { describe, expect, it } from "vitest";
import lao from "./lao-star";
import type { VisualFrame } from "@/types";

interface Outcome {
    next: number;
    probability: number;
    cost: number;
}

interface Action {
    name: string;
    outcomes: Outcome[];
}

interface Input {
    stateCount: number;
    actions: Action[][];
    start: number;
    goal: number;
    heuristic: number[];
}

const input = lao.defaultInput as Input;

const frames = (): VisualFrame[] => [...lao.run(lao.defaultInput)];

/** Exact value iteration over the whole MDP. */
const oracleValues = (): number[] => {
    const values = new Array<number>(input.stateCount).fill(0);
    for (let sweep = 0; sweep < 20000; sweep += 1) {
        let delta = 0;
        const next = values.slice();
        for (let state = 0; state < input.stateCount; state += 1) {
            if (state === input.goal) {
                next[state] = 0;
                continue;
            }
            let best = Infinity;
            for (const action of input.actions[state] ?? []) {
                let total = 0;
                for (const outcome of action.outcomes) {
                    total += outcome.probability * (outcome.cost + values[outcome.next]!);
                }
                best = Math.min(best, total);
            }
            next[state] = best;
            delta = Math.max(delta, Math.abs(best - values[state]!));
        }
        for (let state = 0; state < input.stateCount; state += 1) {
            values[state] = next[state]!;
        }
        if (delta < 1e-12) {
            break;
        }
    }
    return values;
};

describe("LAO*", () => {
    it("yields well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        for (const frame of list) {
            expect(typeof frame.stepNumber).toBe("number");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.meta).toBe("object");
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lao.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        const total = lao.pseudocode?.length ?? 0;
        expect(total).toBeGreaterThanOrEqual(5);
        expect(total).toBeLessThanOrEqual(12);
        for (let line = 0; line < total; line += 1) {
            expect(used.has(line), `line ${line} unreferenced`).toBe(true);
        }
    });

    it("matches exact value iteration at the start state", () => {
        const expected = oracleValues()[input.start];
        const final = frames()[frames().length - 1] as VisualFrame;
        expect(Math.abs(Number(final.meta.startValue) - (expected as number))).toBeLessThan(1e-6);
    });

    it("leaves the goal with value zero", () => {
        const final = frames()[frames().length - 1] as VisualFrame;
        const goalNode = final.entities.find((entity) => entity.id === `node-${input.goal}`);
        expect(goalNode?.label).toContain("=0.00");
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates when the start is the goal", () => {
        const list = [...lao.run({ ...(lao.defaultInput as Input), start: input.goal })];
        expect(list.length).toBeGreaterThan(0);
        const final = list[list.length - 1] as VisualFrame;
        expect(final.meta.startValue).toBe(0);
    });
});
