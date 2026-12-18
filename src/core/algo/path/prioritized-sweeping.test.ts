import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./prioritized-sweeping";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
        usedLines.add(frame.codeLineNumber!);
    });
    expect(usedLines.size).toBe(module.pseudocode!.length);
}

/** Independent oracle: plain value iteration to the fixed point. */
function valueIteration(gamma: number): number[] {
    const rows = 3;
    const cols = 3;
    const goal = 2;
    const actions = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ];
    const move = (state: number, dr: number, dc: number): number => {
        const row = Math.min(rows - 1, Math.max(0, Math.floor(state / cols) + dr));
        const col = Math.min(cols - 1, Math.max(0, (state % cols) + dc));
        return row * cols + col;
    };
    const values = new Array(rows * cols).fill(0);
    for (let iteration = 0; iteration < 100000; iteration += 1) {
        let delta = 0;
        for (let state = 0; state < rows * cols; state += 1) {
            if (state === goal) continue;
            let best = -Infinity;
            for (const [dr, dc] of actions) {
                const next = move(state, dr, dc);
                const reward = -0.04 + (next === goal ? 1 : 0);
                best = Math.max(best, reward + gamma * values[next]!);
            }
            delta = Math.max(delta, Math.abs(best - values[state]!));
            values[state] = best;
        }
        if (delta < 1e-13) break;
    }
    return values;
}

describe("Prioritized Sweeping", () => {
    it("terminates with well-formed frames", () => {
        checkFrames([...module.run(module.defaultInput)]);
    });

    it("converges within the residual bound of the optimal values", () => {
        const gamma = 0.9;
        const theta = 1e-3;
        const frames = [...module.run({ gamma, theta })];
        checkFrames(frames);
        const last = frames[frames.length - 1]!;
        const values = last.meta.values as number[];
        const expected = valueIteration(gamma);
        const bound = theta / (1 - gamma);
        values.forEach((value, state) => {
            if (state === 2) {
                expect(value).toBe(0);
            } else {
                expect(Math.abs(value - expected[state]!)).toBeLessThanOrEqual(bound + 1e-9);
            }
        });
        expect(Number(last.meta.maxPriority)).toBeLessThanOrEqual(theta);
    });

    it("falls back to safe parameters for a degenerate discount and threshold", () => {
        const frames = [...module.run({ gamma: 1, theta: 0 })];
        const last = frames[frames.length - 1]!;
        expect(last.meta.gamma).toBe(0.9);
        expect(last.meta.theta).toBe(1e-3);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...module.run(module.defaultInput)]);
        const second = JSON.stringify([...module.run(module.defaultInput)]);
        expect(first).toBe(second);
    });
});
