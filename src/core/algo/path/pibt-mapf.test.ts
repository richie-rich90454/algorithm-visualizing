/**
 * pibt-mapf.test.ts - Independent joint-state BFS oracle, collision and swap
 * checks, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./pibt-mapf";

type Cell = [number, number];
interface AgentInput {
    start: Cell;
    goal: Cell;
}

const key = ([x, y]: Cell): string => `${x},${y}`;

/** Brute-force optimal makespan over the joint configuration space. */
function oracle(input: {
    width: number;
    height: number;
    blocked: Cell[];
    agents: AgentInput[];
}): number {
    const blocked = new Set(input.blocked.map(key));
    const n = input.agents.length;
    const start = input.agents.map((agent) => key(agent.start));
    const goals = input.agents.map((agent) => key(agent.goal));
    const goalKey = goals.join("|");
    const queue: Array<{ state: string[]; dist: number }> = [{ state: start, dist: 0 }];
    const seen = new Set<string>([start.join("|")]);
    const moves = (cell: string): string[] => {
        const [x, y] = cell.split(",").map(Number) as [number, number];
        const out = [`${x},${y}`];
        for (const [dx, dy] of [
            [0, -1],
            [1, 0],
            [0, 1],
            [-1, 0],
        ] as Cell[]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= input.width || ny < 0 || ny >= input.height) {
                continue;
            }
            if (blocked.has(`${nx},${ny}`)) {
                continue;
            }
            out.push(`${nx},${ny}`);
        }
        return out;
    };
    while (queue.length > 0) {
        const { state, dist } = queue.shift()!;
        if (state.join("|") === goalKey) {
            return dist;
        }
        const options = state.map(moves);
        const expand = (index: number, chosen: string[]): void => {
            if (index === n) {
                for (let a = 0; a < n; a += 1) {
                    for (let b = a + 1; b < n; b += 1) {
                        if (chosen[a] === state[b] && chosen[b] === state[a]) {
                            return;
                        }
                    }
                }
                const joined = chosen.join("|");
                if (!seen.has(joined)) {
                    seen.add(joined);
                    queue.push({ state: [...chosen], dist: dist + 1 });
                }
                return;
            }
            for (const option of options[index] ?? []) {
                if (chosen.includes(option)) {
                    continue;
                }
                chosen.push(option);
                expand(index + 1, chosen);
                chosen.pop();
            }
        };
        expand(0, []);
    }
    return Infinity;
}

describe("PIBT", () => {
    const input = mod.defaultInput as {
        width: number;
        height: number;
        blocked: Cell[];
        agents: AgentInput[];
    };

    it("solves the instance and is no better than the optimal makespan", () => {
        const frames = [...mod.run(input)];
        const applied = frames.filter((frame) => frame.meta["applied"] === true);
        const makespan = applied.length;
        const optimal = oracle(input);
        expect(Number.isFinite(optimal)).toBe(true);
        expect(makespan).toBeGreaterThanOrEqual(optimal);
        const last = frames[frames.length - 1]!;
        expect(last.meta["solved"]).toBe(true);
        expect(makespan).toBeLessThan((input as { maxSteps?: number }).maxSteps ?? 40);
    });

    it("produces collision-free, swap-free moves of at most one cell", () => {
        const frames = [...mod.run(input)];
        const applied = frames.filter((frame) => frame.meta["applied"] === true);
        let previous = input.agents.map((agent) => key(agent.start));
        for (const frame of applied) {
            const current = String(frame.meta["positions"]).split("|");
            expect(new Set(current).size).toBe(current.length);
            for (let agent = 0; agent < current.length; agent += 1) {
                const [px, py] = (previous[agent] as string).split(",").map(Number) as [number, number];
                const [cx, cy] = (current[agent] as string).split(",").map(Number) as [number, number];
                expect(Math.abs(px - cx) + Math.abs(py - cy)).toBeLessThanOrEqual(1);
            }
            for (let a = 0; a < current.length; a += 1) {
                for (let b = a + 1; b < current.length; b += 1) {
                    expect(current[a] === previous[b] && current[b] === previous[a]).toBe(false);
                }
            }
            previous = current;
        }
        const goals = input.agents.map((agent) => key(agent.goal));
        expect(previous).toEqual(goals);
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
