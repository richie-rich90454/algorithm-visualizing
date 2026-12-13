/**
 * prioritized-planning.test.ts – Validates paths and compares the makespan
 * against an exhaustive joint breadth-first search.
 */

import { describe, expect, it } from "vitest";
import prioritizedPlanning from "./prioritized-planning";
import type { VisualFrame } from "@/types";

type Cell = [number, number];

interface Task {
    width: number;
    height: number;
    obstacles: Cell[];
    agents: Array<{ start: Cell; goal: Cell }>;
}

const moves: Cell[] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [0, 0],
];

function collect(input: unknown = prioritizedPlanning.defaultInput): VisualFrame[] {
    return [...prioritizedPlanning.run(input)];
}

function optimalMakespan(task: Task): number {
    const blocked = new Set(task.obstacles.map(([r, c]) => `${r},${c}`));
    const starts = task.agents.map((agent) => agent.start);
    const goals = task.agents.map((agent) => agent.goal);
    const key = (positions: Cell[]): string => positions.map(([r, c]) => `${r},${c}`).join("|");
    const valid = ([r, c]: Cell): boolean => r >= 0 && r < task.height && c >= 0 && c < task.width && !blocked.has(`${r},${c}`);
    const visited = new Set<string>([key(starts)]);
    let frontier: Cell[][] = [starts];
    for (let time = 0; frontier.length > 0; time += 1) {
        for (const positions of frontier) {
            if (positions.every(([r, c], i) => r === goals[i]?.[0] && c === goals[i]?.[1])) {
                return time;
            }
        }
        const next: Cell[][] = [];
        for (const positions of frontier) {
            const choices = positions.map((position) =>
                moves
                    .map(([dr, dc]): Cell => [position[0] + dr, position[1] + dc])
                    .filter(valid),
            );
            const build = (index: number, current: Cell[]): void => {
                if (index === choices.length) {
                    const occupied = new Set(current.map(([r, c]) => `${r},${c}`));
                    if (occupied.size !== current.length) {
                        return;
                    }
                    for (let i = 0; i < current.length; i += 1) {
                        for (let j = i + 1; j < current.length; j += 1) {
                            const a = positions[i] as Cell;
                            const b = positions[j] as Cell;
                            const na = current[i] as Cell;
                            const nb = current[j] as Cell;
                            if (na[0] === b[0] && na[1] === b[1] && nb[0] === a[0] && nb[1] === a[1] && (a[0] !== b[0] || a[1] !== b[1])) {
                                return;
                            }
                        }
                    }
                    const encoded = key(current);
                    if (!visited.has(encoded)) {
                        visited.add(encoded);
                        next.push(current);
                    }
                    return;
                }
                for (const choice of choices[index] ?? []) {
                    build(index + 1, [...current, choice]);
                }
            };
            build(0, []);
        }
        frontier = next;
    }
    return -1;
}

function parsePaths(frame: VisualFrame): Cell[][] {
    const text = String(frame.meta.paths);
    if (!text) {
        return [];
    }
    return text.split(" | ").map((segment) => {
        const body = segment.slice(segment.indexOf(":") + 1).trim();
        return body
            .split(" ")
            .filter(Boolean)
            .map((pair) => pair.split(",").map(Number) as Cell);
    });
}

describe("PrioritizedPlanning", () => {
    const frames = collect();

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(prioritizedPlanning.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            (prioritizedPlanning.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("returns valid collision-free paths no shorter than the joint optimum", () => {
        const task = prioritizedPlanning.defaultInput as Task;
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.codeLineNumber).toBe(5);
        const paths = parsePaths(last);
        expect(paths.length).toBe(task.agents.length);
        paths.forEach((path, index) => {
            const agent = task.agents[index];
            expect(path[0]).toEqual(agent?.start);
            expect(path[path.length - 1]).toEqual(agent?.goal);
            for (let t = 0; t < path.length - 1; t += 1) {
                const [r, c] = path[t] as Cell;
                const [nr, nc] = path[t + 1] as Cell;
                expect(Math.abs(nr - r) + Math.abs(nc - c)).toBeLessThanOrEqual(1);
            }
            for (const [r, c] of path) {
                expect(task.obstacles.some(([br, bc]) => br === r && bc === c)).toBe(false);
            }
        });
        const positionAt = (path: Cell[], time: number): Cell => path[Math.min(time, path.length - 1)] as Cell;
        const horizon = Math.max(...paths.map((path) => path.length));
        for (let time = 0; time < horizon; time += 1) {
            for (let i = 0; i < paths.length; i += 1) {
                for (let j = i + 1; j < paths.length; j += 1) {
                    const pi = positionAt(paths[i] as Cell[], time);
                    const pj = positionAt(paths[j] as Cell[], time);
                    expect(pi).not.toEqual(pj);
                    const ni = positionAt(paths[i] as Cell[], time + 1);
                    const nj = positionAt(paths[j] as Cell[], time + 1);
                    const swap = ni[0] === pj[0] && ni[1] === pj[1] && nj[0] === pi[0] && nj[1] === pi[1] && pi[0] !== pj[0];
                    expect(swap).toBe(false);
                }
            }
        }
        const makespan = Math.max(...paths.map((path) => path.length - 1));
        const optimal = optimalMakespan(task);
        expect(optimal).toBeGreaterThanOrEqual(0);
        expect(makespan).toBeGreaterThanOrEqual(optimal);
    });

    it("can fail on an instance that has a joint solution", () => {
        const task: Task = {
            width: 3,
            height: 3,
            obstacles: [
                [0, 0],
                [0, 2],
                [1, 2],
                [2, 0],
                [2, 2],
            ],
            agents: [
                { start: [0, 1], goal: [1, 1] },
                { start: [2, 1], goal: [0, 1] },
            ],
        };
        const run = collect(task);
        const last = run[run.length - 1] as VisualFrame;
        expect(last.meta.failed).toBe(1);
        expect(optimalMakespan(task)).toBeGreaterThanOrEqual(0);
    });

    it("terminates and is deterministic", () => {
        const again = collect();
        expect(JSON.stringify(again)).toBe(JSON.stringify(frames));
        expect(frames.length).toBeGreaterThan(1);
    });
});
