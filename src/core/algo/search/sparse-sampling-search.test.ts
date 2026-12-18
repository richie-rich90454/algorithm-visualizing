import { describe, expect, it } from "vitest";
import mod from "./sparse-sampling-search";

interface Action {
    name: string;
    reward: number;
    next: number[];
}

const GAMMA = 1;

function expectimax(state: number, depth: number, actions: Action[][]): number {
    const options = actions[state] ?? [];
    if (depth === 0 || options.length === 0) return 0;
    let best = -Infinity;
    for (const action of options) {
        let nextValue = 0;
        for (const next of action.next) nextValue += expectimax(next, depth - 1, actions);
        nextValue /= action.next.length;
        best = Math.max(best, action.reward + GAMMA * nextValue);
    }
    return best;
}

function bestActionName(state: number, depth: number, actions: Action[][]): string {
    const options = actions[state] ?? [];
    if (depth === 0 || options.length === 0) return "none";
    let best = -Infinity;
    let name = "none";
    for (const action of options) {
        let nextValue = 0;
        for (const next of action.next) nextValue += expectimax(next, depth - 1, actions);
        nextValue /= action.next.length;
        const q = action.reward + GAMMA * nextValue;
        if (q > best) {
            best = q;
            name = action.name;
        }
    }
    return name;
}

function runAll(input: unknown) {
    const all = [...mod.run(input)];
    return { all, final: all[all.length - 1]! };
}

describe("Sparse Sampling Search", () => {
    it("matches depth-limited expectimax when transitions are deterministic", () => {
        const input = mod.defaultInput as {
            states: string[];
            actions: Action[][];
            start: number;
            horizon: number;
            branching: number;
            actionSamples: number;
        };
        const { final } = runAll(input);
        const expected = expectimax(input.start, input.horizon, input.actions);
        expect(final.meta["bestValue"]).toBeCloseTo(expected, 6);
        expect(final.meta["bestAction"]).toBe(
            bestActionName(input.start, input.horizon, input.actions),
        );
    });

    it("brackets the estimate between the extreme returns", () => {
        const actions: Action[][] = [
            [
                { name: "left", reward: -2, next: [1, 2] },
                { name: "right", reward: 3, next: [2, 1] },
            ],
            [{ name: "stay", reward: 1, next: [1] }],
            [{ name: "end", reward: 4, next: [] }],
        ];
        const { final } = runAll({
            states: ["S", "A", "B"],
            actions,
            start: 0,
            horizon: 3,
            branching: 4,
            actionSamples: 2,
            seed: 11,
        });
        const value = final.meta["bestValue"] as number;
        expect(value).toBeGreaterThanOrEqual(-6);
        expect(value).toBeLessThanOrEqual(21);
    });

    it("emits well-formed array frames with in-range code lines", () => {
        const { all } = runAll(mod.defaultInput);
        expect(all.length).toBeGreaterThan(3);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            for (const entity of frame.entities) expect(entity.type).toBe("bar");
        });
        const lines = new Set(all.map((frame) => frame.codeLineNumber));
        mod.pseudocode!.forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("is deterministic for a fixed seed", () => {
        const a = runAll(mod.defaultInput).all.map((frame) => frame.meta);
        const b = runAll(mod.defaultInput).all.map((frame) => frame.meta);
        expect(a).toEqual(b);
        expect(a.length).toBeLessThan(2000);
    });
});
