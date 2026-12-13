/**
 * cooperative-a-star.test.ts - Validates the joint plan for collisions and
 * compares its makespan with an exhaustive joint-state BFS.
 */

import { describe, expect, it } from "vitest";
import cooperativeAStar from "./cooperative-a-star";

interface Agent {
    id?: string;
    start: [number, number];
    goal: [number, number];
}

interface Task {
    rows: number;
    cols: number;
    blocked: Array<[number, number]>;
    agents: Agent[];
    maxTime: number;
}

const collect = (input: unknown = cooperativeAStar.defaultInput) => [
    ...cooperativeAStar.run(input),
];

const MOVES: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
];

/** Independent joint-state BFS for the minimum makespan. */
function jointOptimum(task: Task): number {
    const blocked = new Set(task.blocked.map(([r, c]) => `${r},${c}`));
    const agents = task.agents;
    const encode = (positions: Array<[number, number]>): string =>
        positions.map(([r, c]) => `${r},${c}`).join("|");
    const start = encode(agents.map((agent) => agent.start));
    const goal = encode(agents.map((agent) => agent.goal));
    const queue: Array<{ key: string; positions: Array<[number, number]>; depth: number }> = [
        { key: start, positions: agents.map((agent) => agent.start), depth: 0 },
    ];
    const seen = new Set<string>([start]);

    while (queue.length > 0) {
        const current = queue.shift();
        if (!current) {
            continue;
        }
        if (current.key === goal) {
            return current.depth;
        }
        if (current.depth >= task.maxTime) {
            continue;
        }

        const options = agents.map((_, index) => {
            const [r, c] = current.positions[index] as [number, number];
            const list: Array<[number, number]> = [[r, c]];
            for (const [dr, dc] of MOVES) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr >= 0 && nr < task.rows && nc >= 0 && nc < task.cols && !blocked.has(`${nr},${nc}`)) {
                    list.push([nr, nc]);
                }
            }
            return list;
        });

        const expand = (index: number, next: Array<[number, number]>): void => {
            if (index === agents.length) {
                const cells = new Set(next.map(([r, c]) => `${r},${c}`));
                if (cells.size !== next.length) {
                    return;
                }
                for (let i = 0; i < next.length; i += 1) {
                    for (let j = i + 1; j < next.length; j += 1) {
                        const fromA = current.positions[i] as [number, number];
                        const fromB = current.positions[j] as [number, number];
                        const toA = next[i] as [number, number];
                        const toB = next[j] as [number, number];
                        if (
                            fromA[0] === toB[0] &&
                            fromA[1] === toB[1] &&
                            fromB[0] === toA[0] &&
                            fromB[1] === toA[1]
                        ) {
                            return;
                        }
                    }
                }
                const key = encode(next);
                if (!seen.has(key)) {
                    seen.add(key);
                    queue.push({ key, positions: next.map((cell) => [...cell] as [number, number]), depth: current.depth + 1 });
                }
                return;
            }
            for (const option of options[index] ?? []) {
                expand(index + 1, [...next, option]);
            }
        };
        expand(0, []);
    }
    return Infinity;
}

describe("CooperativeAStar", () => {
    it("emits well-formed, sequential frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(cooperativeAStar.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(cooperativeAStar.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
        });
    });

    it("produces a collision-free plan no better than the joint optimum", () => {
        const task = cooperativeAStar.defaultInput as Task;
        const frames = collect();
        const final = frames[frames.length - 1];
        expect(final?.meta.success).toBe(true);

        const encoded = final?.meta.paths as unknown as string[];
        const paths = encoded.map((path) => path.split(">").map((cell) => cell.split(",").map(Number) as [number, number]));

        const blocked = new Set(task.blocked.map(([r, c]) => `${r},${c}`));
        paths.forEach((path, index) => {
            const agent = task.agents[index] as Agent;
            expect(path[0]).toEqual(agent.start);
            expect(path[path.length - 1]).toEqual(agent.goal);
            for (let t = 0; t < path.length; t += 1) {
                const [r, c] = path[t] as [number, number];
                expect(blocked.has(`${r},${c}`)).toBe(false);
                if (t > 0) {
                    const [pr, pc] = path[t - 1] as [number, number];
                    const distance = Math.abs(r - pr) + Math.abs(c - pc);
                    expect(distance).toBeLessThanOrEqual(1);
                }
            }
        });

        const longest = Math.max(...paths.map((path) => path.length));
        for (let t = 0; t < longest; t += 1) {
            const occupied = paths.map((path) => path[Math.min(t, path.length - 1)] as [number, number]);
            expect(new Set(occupied.map(([r, c]) => `${r},${c}`)).size).toBe(paths.length);
            if (t < longest - 1) {
                const next = paths.map((path) => path[Math.min(t + 1, path.length - 1)] as [number, number]);
                for (let i = 0; i < paths.length; i += 1) {
                    for (let j = i + 1; j < paths.length; j += 1) {
                        const a = occupied[i] as [number, number];
                        const b = occupied[j] as [number, number];
                        const an = next[i] as [number, number];
                        const bn = next[j] as [number, number];
                        expect(
                            a[0] === bn[0] && a[1] === bn[1] && b[0] === an[0] && b[1] === an[1],
                        ).toBe(false);
                    }
                }
            }
        }

        const makespan = longest - 1;
        expect(makespan).toBeGreaterThanOrEqual(jointOptimum(task));
    });

    it("is optimal for a single agent", () => {
        const input: Task = {
            rows: 5,
            cols: 5,
            blocked: [
                [2, 1],
                [2, 2],
                [2, 3],
            ],
            agents: [{ id: "solo", start: [0, 0], goal: [4, 4] }],
            maxTime: 40,
        };
        const frames = collect(input);
        const final = frames[frames.length - 1];
        expect(final?.meta.success).toBe(true);
        expect((final?.meta.costs as unknown as number[])[0]).toBe(8);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
