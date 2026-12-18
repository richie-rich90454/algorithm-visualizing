/**
 * graph-prisoners-dilemma.test.ts – Independent payoff/update oracle, a hand
 * example, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./graph-prisoners-dilemma";
import type { VisualFrame } from "@/types";

type Strategy = "C" | "D";
type PdInput = {
    graph: Record<string, string[]>;
    strategies: Record<string, Strategy>;
    rounds: number;
    temptation: number;
    reward: number;
    punishment: number;
    sucker: number;
};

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

/** Independent replay of the synchronous payoff-and-imitate rule. */
function replay(input: PdInput): {
    strategies: Record<string, Strategy>;
    scores: Record<string, number>;
} {
    const ids = [
        ...new Set([...Object.keys(input.graph), ...Object.values(input.graph).flat()]),
    ].sort();
    const strategy: Record<string, Strategy> = {};
    for (const id of ids) strategy[id] = input.strategies[id] === "D" ? "D" : "C";
    const neighbors = new Map<string, Set<string>>();
    for (const id of ids) neighbors.set(id, new Set());
    for (const [u, list] of Object.entries(input.graph)) {
        for (const v of list) {
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
        }
    }
    const payoff = (a: Strategy, b: Strategy): number => {
        if (a === "C") return b === "C" ? input.reward : input.sucker;
        return b === "C" ? input.temptation : input.punishment;
    };
    const scoresOf = (): Record<string, number> => {
        const scores: Record<string, number> = {};
        for (const id of ids) {
            let total = 0;
            for (const neighbor of neighbors.get(id) ?? [])
                total += payoff(strategy[id] as Strategy, strategy[neighbor] as Strategy);
            scores[id] = total;
        }
        return scores;
    };
    for (let round = 0; round < input.rounds; round += 1) {
        const scores = scoresOf();
        const next: Record<string, Strategy> = {};
        for (const id of ids) {
            let bestId = id;
            for (const neighbor of neighbors.get(id) ?? []) {
                if (
                    (scores[neighbor] as number) > (scores[bestId] as number) ||
                    ((scores[neighbor] as number) === (scores[bestId] as number) &&
                        neighbor < bestId)
                ) {
                    bestId = neighbor;
                }
            }
            next[id] =
                (scores[bestId] as number) > (scores[id] as number)
                    ? (strategy[bestId] as Strategy)
                    : (strategy[id] as Strategy);
        }
        for (const id of ids) strategy[id] = next[id] as Strategy;
    }
    return { strategies: strategy, scores: scoresOf() };
}

describe("Spatial Prisoner's Dilemma", () => {
    it("matches the independent replay on the default input", () => {
        const input = mod.defaultInput as PdInput;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = replay(input);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["strategies"]).toEqual(expected.strategies);
        expect(last?.["scores"]).toEqual(expected.scores);
    });

    it("resolves a single exploited cooperator by imitation", () => {
        const frames = [
            ...mod.run({
                graph: { A: ["B"], B: ["A"] },
                strategies: { A: "C", B: "D" },
                rounds: 1,
                temptation: 5,
                reward: 3,
                punishment: 1,
                sucker: 0,
            }),
        ];
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["strategies"]).toEqual({ A: "D", B: "D" });
        expect(last?.["cooperation"]).toBe(0);
    });

    it("keeps vertices that only appear as neighbors", () => {
        const input: PdInput = {
            graph: { A: ["B"], B: ["A", "C"] },
            strategies: { A: "C", B: "C", C: "D" },
            rounds: 2,
            temptation: 5,
            reward: 3,
            punishment: 1,
            sucker: 0,
        };
        const frames = [...mod.run(input)];
        const strategies = frames[frames.length - 1]?.meta["strategies"] as Record<string, string>;
        expect(Object.keys(strategies).sort()).toEqual(["A", "B", "C"]);
        expect(strategies).toEqual(replay(input).strategies);
    });

    it("references every pseudocode line on the default input", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first.map((frame) => frame.meta))).toBe(
            JSON.stringify(second.map((frame) => frame.meta)),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
