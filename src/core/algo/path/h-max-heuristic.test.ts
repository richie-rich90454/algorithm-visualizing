/**
 * h-max-heuristic.test.ts - Optimal-plan oracle and admissibility checks.
 *
 * The test solves the planning task exactly with Dijkstra over fact sets, then
 * verifies that h-max never exceeds that optimum and matches a separately
 * written fixpoint computation.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./h-max-heuristic";

interface Action {
    name: string;
    pre: string[];
    add: string[];
    del: string[];
    cost: number;
}

const input = mod.defaultInput as { init: string[]; goal: string[]; actions: Action[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function factsOf(): string[] {
    const facts: string[] = [];
    const seen = new Set<string>();
    const add = (fact: string): void => {
        if (!seen.has(fact)) {
            seen.add(fact);
            facts.push(fact);
        }
    };
    input.init.forEach(add);
    input.goal.forEach(add);
    for (const action of input.actions) {
        action.pre.forEach(add);
        action.add.forEach(add);
        action.del.forEach(add);
    }
    return facts;
}

function maskOf(state: string[]): number {
    const index = new Map(factsOf().map((fact, i) => [fact, i]));
    return state.reduce((mask, fact) => mask | (1 << (index.get(fact) ?? 0)), 0);
}

function optimalCost(): number {
    const start = maskOf(input.init);
    const goal = maskOf(input.goal);
    const dist = new Map<number, number>([[start, 0]]);
    const frontier: Array<[number, number]> = [[0, start]];
    while (frontier.length > 0) {
        frontier.sort((a, b) => a[0] - b[0]);
        const [cost, state] = frontier.shift() as [number, number];
        if (cost !== dist.get(state)) continue;
        if ((state & goal) === goal) return cost;
        for (const action of input.actions) {
            const pre = maskOf(action.pre);
            if ((state & pre) !== pre) continue;
            const next = (state | maskOf(action.add)) & ~maskOf(action.del);
            const candidate = cost + action.cost;
            if (candidate < (dist.get(next) ?? Number.POSITIVE_INFINITY)) {
                dist.set(next, candidate);
                frontier.push([candidate, next]);
            }
        }
    }
    return Number.POSITIVE_INFINITY;
}

function referenceHMax(): number {
    const facts = factsOf();
    const index = new Map(facts.map((fact, i) => [fact, i]));
    const cost = facts.map((fact) => (input.init.includes(fact) ? 0 : Number.POSITIVE_INFINITY));
    let changed = true;
    while (changed) {
        changed = false;
        for (const action of input.actions) {
            const preCosts = action.pre.map((fact) => cost[index.get(fact) ?? 0] ?? Number.POSITIVE_INFINITY);
            if (!preCosts.every((value) => Number.isFinite(value))) continue;
            const candidate = Math.max(...preCosts) + action.cost;
            for (const fact of action.add) {
                const target = index.get(fact) ?? 0;
                if (candidate < (cost[target] ?? Number.POSITIVE_INFINITY)) {
                    cost[target] = candidate;
                    changed = true;
                }
            }
        }
    }
    let value = 0;
    for (const fact of input.goal) {
        const c = cost[index.get(fact) ?? 0] ?? Number.POSITIVE_INFINITY;
        if (!Number.isFinite(c)) return Number.POSITIVE_INFINITY;
        value = Math.max(value, c);
    }
    return value;
}

describe("HMaxHeuristic", () => {
    it("is admissible against the exact optimal plan cost", () => {
        const optimum = optimalCost();
        const final = drain().at(-1) as VisualFrame;
        const reported = final.meta.hMax === "infinity" ? Number.POSITIVE_INFINITY : Number(final.meta.hMax);
        expect(reported).toBeLessThanOrEqual(optimum);
    });

    it("matches an independent fixpoint implementation", () => {
        const expected = referenceHMax();
        const final = drain().at(-1) as VisualFrame;
        const reported = final.meta.hMax === "infinity" ? Number.POSITIVE_INFINITY : Number(final.meta.hMax);
        expect(reported).toBe(expected);
    });

    it("emits well-formed frames", () => {
        drain().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeDefined();
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            const idSet = new Set(ids);
            for (const edge of frame.edges) {
                expect(idSet.has(edge.sourceId)).toBe(true);
                expect(idSet.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
