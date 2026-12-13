import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./average-reward-mdp";

interface ActionModel {
    from: number;
    name: string;
    to: Array<[number, number]>;
    reward: number;
}

function optimalGain(states: number, actions: ActionModel[]): number {
    const byState: ActionModel[][] = Array.from({ length: states }, () => []);
    for (const action of actions) byState[action.from]?.push(action);

    let best = Number.NEGATIVE_INFINITY;
    const choices = new Array<number>(states).fill(0);
    const total = byState.reduce((count, options) => count * Math.max(1, options.length), 1);
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        for (let s = 0; s < states; s += 1) {
            const options = byState[s] ?? [];
            const size = Math.max(1, options.length);
            choices[s] = rest % size;
            rest = Math.floor(rest / size);
        }
        const transition = Array.from({ length: states }, () => new Array<number>(states).fill(0));
        const reward = new Array<number>(states).fill(0);
        for (let s = 0; s < states; s += 1) {
            const action = byState[s]?.[choices[s] ?? 0];
            if (!action) continue;
            reward[s] = action.reward;
            for (const [next, probability] of action.to) {
                if (next >= 0 && next < states) transition[s][next] = (transition[s]?.[next] ?? 0) + probability;
            }
        }
        // Stationary distribution by power iteration on the row-stochastic matrix.
        let pi = new Array<number>(states).fill(1 / states);
        for (let iteration = 0; iteration < 5000; iteration += 1) {
            const next = new Array<number>(states).fill(0);
            for (let i = 0; i < states; i += 1) {
                for (let j = 0; j < states; j += 1) {
                    next[j] = (next[j] ?? 0) + (pi[i] ?? 0) * (transition[i]?.[j] ?? 0);
                }
            }
            const sum = next.reduce((a, b) => a + b, 0);
            pi = next.map((value) => value / (sum || 1));
        }
        let gain = 0;
        for (let s = 0; s < states; s += 1) gain += (pi[s] ?? 0) * (reward[s] ?? 0);
        best = Math.max(best, gain);
    }
    return best;
}

function checkFrames(frames: VisualFrame[], states: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(states + 1);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect(used.size).toBe(lines.length);
}

describe("AverageRewardMdp", () => {
    it("matches the best policy found by enumerating deterministic policies", () => {
        const input = mod.defaultInput as { states: number; actions: ActionModel[] };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const expected = optimalGain(input.states, input.actions);
        expect(Number(final?.meta["gain"])).toBeCloseTo(expected, 5);
    });

    it("handles a single-state process with a known gain", () => {
        const frames = [
            ...mod.run({
                states: 1,
                start: 0,
                actions: [{ from: 0, name: "stay", to: [[0, 1]], reward: 3.25 }],
            }),
        ];
        expect(Number(frames[frames.length - 1]?.meta["gain"])).toBeCloseTo(3.25, 6);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], 3);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(2000);
    });
});
