/**
 * priority-based-search.test.ts - Validates the returned multi-agent plan
 * against a joint-state Dijkstra lower bound.
 */

import { describe, expect, it } from "vitest";
import mod from "./priority-based-search";

interface Agent {
    start: [number, number];
    goal: [number, number];
}

function jointOptimum(
    rows: number,
    cols: number,
    obstacles: Array<[number, number]>,
    agents: Agent[],
): number {
    if (agents.length !== 2) return -1;
    const blocked = new Set(obstacles.map(([r, c]) => `${r},${c}`));
    const inside = (r: number, c: number): boolean =>
        r >= 0 && r < rows && c >= 0 && c < cols && !blocked.has(`${r},${c}`);
    const [a, b] = agents as [Agent, Agent];
    const key = (r0: number, c0: number, r1: number, c1: number, d0: number, d1: number): string =>
        `${r0},${c0},${r1},${c1},${d0},${d1}`;
    const dist = new Map<string, number>();
    const start = key(a.start[0], a.start[1], b.start[0], b.start[1], 0, 0);
    dist.set(start, 0);
    const queue: Array<[number, string]> = [[0, start]];
    const moves = [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ] as Array<[number, number]>;
    while (queue.length > 0) {
        queue.sort((x, y) => x[0] - y[0]);
        const [cost, state] = queue.shift() as [number, string];
        if ((dist.get(state) ?? Infinity) < cost) continue;
        const [r0, c0, r1, c1, d0, d1] = state.split(",").map(Number) as [
            number,
            number,
            number,
            number,
            number,
            number,
        ];
        if (d0 === 1 && d1 === 1) return cost;
        const options0: Array<[number, number]> = d0 === 1 ? [[r0, c0]] : moves.map(([dr, dc]) => [r0 + dr, c0 + dc]);
        const options1: Array<[number, number]> = d1 === 1 ? [[r1, c1]] : moves.map(([dr, dc]) => [r1 + dr, c1 + dc]);
        for (const [nr0, nc0] of options0) {
            if (!inside(nr0, nc0)) continue;
            for (const [nr1, nc1] of options1) {
                if (!inside(nr1, nc1)) continue;
                if (nr0 === nr1 && nc0 === nc1) continue;
                // Edge swap: both agents traverse the same edge in opposite directions.
                if (nr0 === r1 && nc0 === c1 && nr1 === r0 && nc1 === c0) continue;
                const nd0 = d0 === 1 || (nr0 === a.goal[0] && nc0 === a.goal[1]) ? 1 : 0;
                const nd1 = d1 === 1 || (nr1 === b.goal[0] && nc1 === b.goal[1]) ? 1 : 0;
                const nextState = key(nr0, nc0, nr1, nc1, nd0, nd1);
                const nextCost = cost + (d0 === 0 ? 1 : 0) + (d1 === 0 ? 1 : 0);
                if (nextCost < (dist.get(nextState) ?? Infinity)) {
                    dist.set(nextState, nextCost);
                    queue.push([nextCost, nextState]);
                }
            }
        }
    }
    return Infinity;
}

describe("Priority-Based Search (Multi-Agent)", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(8);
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

    it("returns a valid conflict-free plan whose cost matches the reported lengths", () => {
        const task = mod.defaultInput as {
            rows: number;
            cols: number;
            obstacles: Array<[number, number]>;
            agents: Agent[];
        };
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        const bestCost = Number(last?.meta.bestCost);
        expect(bestCost).toBeGreaterThanOrEqual(0);
        const lengths = String(last?.meta.pathLengths)
            .split(",")
            .filter((entry) => entry.length > 0)
            .map(Number);
        expect(lengths.reduce((sum, value) => sum + value, 0)).toBe(bestCost);

        // Rebuild one trajectory per agent from the space-time table.
        const trajectories: Array<Array<[number, number]>> = task.agents.map(() => []);
        const cells = (last?.entities ?? [])
            .filter((entity) => String(entity.id).startsWith("agent-"))
            .sort(
                (x, y) =>
                    Number(x.metadata.agent) - Number(y.metadata.agent) ||
                    Number(x.metadata.time) - Number(y.metadata.time),
            );
        for (const cell of cells) {
            const agent = Number(cell.metadata.agent);
            const [r, c] = String(cell.label).split(",").map(Number) as [number, number];
            (trajectories[agent] as Array<[number, number]>).push([r, c]);
        }

        const blocked = new Set(task.obstacles.map(([r, c]) => `${r},${c}`));
        trajectories.forEach((trajectory, index) => {
            const agent = task.agents[index] as Agent;
            expect(trajectory[0]).toEqual(agent.start);
            expect(trajectory[trajectory.length - 1]).toEqual(agent.goal);
            for (let t = 1; t < trajectory.length; t += 1) {
                const [r0, c0] = trajectory[t - 1] as [number, number];
                const [r1, c1] = trajectory[t] as [number, number];
                expect(Math.abs(r1 - r0) + Math.abs(c1 - c0)).toBeLessThanOrEqual(1);
                expect(blocked.has(`${r1},${c1}`)).toBe(false);
            }
        });

        const longest = Math.max(...trajectories.map((trajectory) => trajectory.length));
        for (let t = 0; t < longest; t += 1) {
            const positions = trajectories.map((trajectory) => {
                const [r, c] = trajectory[Math.min(t, trajectory.length - 1)] as [number, number];
                return `${r},${c}`;
            });
            expect(new Set(positions).size).toBe(positions.length);
            for (let a = 0; a < trajectories.length; a += 1) {
                for (let b = a + 1; b < trajectories.length; b += 1) {
                    const a0 = trajectories[a]?.[Math.min(t, (trajectories[a]?.length ?? 1) - 1)];
                    const a1 = trajectories[a]?.[Math.min(t + 1, (trajectories[a]?.length ?? 1) - 1)];
                    const b0 = trajectories[b]?.[Math.min(t, (trajectories[b]?.length ?? 1) - 1)];
                    const b1 = trajectories[b]?.[Math.min(t + 1, (trajectories[b]?.length ?? 1) - 1)];
                    if (!a0 || !a1 || !b0 || !b1) continue;
                    const swap =
                        a0[0] === b1[0] && a0[1] === b1[1] && a1[0] === b0[0] && a1[1] === b0[1];
                    expect(swap).toBe(false);
                }
            }
        }
    });

    it("is no better than the joint-state optimum", () => {
        const task = mod.defaultInput as {
            rows: number;
            cols: number;
            obstacles: Array<[number, number]>;
            agents: Agent[];
        };
        const frames = [...mod.run(mod.defaultInput)];
        const bestCost = Number(frames[frames.length - 1]?.meta.bestCost);
        const optimum = jointOptimum(task.rows, task.cols, task.obstacles, task.agents);
        expect(Number.isFinite(optimum)).toBe(true);
        expect(bestCost).toBeGreaterThanOrEqual(optimum);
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
