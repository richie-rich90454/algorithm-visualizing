/**
 * orienteering-problem.test.ts – Exhaustive simple-path oracle and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import orienteering from "./orienteering-problem";

type Edge = [string, string, number];
interface Task {
    vertices: string[];
    edges: Edge[];
    prizes: Record<string, number>;
    start: string;
    end: string;
    budget: number;
}

const task = orienteering.defaultInput as Task;

/** Enumerate every simple path from start to end within budget, maximizing prize. */
function bruteForce(input: Task): number {
    const adjacency = new Map<string, Array<[string, number]>>(input.vertices.map((v) => [v, []]));
    for (const [a, b, w] of input.edges) {
        adjacency.get(a)?.push([b, w]);
        adjacency.get(b)?.push([a, w]);
    }
    let best = -Infinity;
    const visit = (current: string, length: number, prize: number, seen: Set<string>): void => {
        if (current === input.end) {
            best = Math.max(best, prize);
        }
        for (const [next, weight] of adjacency.get(current) ?? []) {
            if (seen.has(next) || length + weight > input.budget) {
                continue;
            }
            seen.add(next);
            visit(next, length + weight, prize + (input.prizes[next] ?? 0), seen);
            seen.delete(next);
        }
    };
    const seen = new Set<string>([input.start]);
    visit(input.start, 0, input.prizes[input.start] ?? 0, seen);
    return best === -Infinity ? 0 : best;
}

/** Drain the generator, failing loudly if it never stops. */
function drain(): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of orienteering.run(orienteering.defaultInput)) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("OrienteeringProblem", () => {
    it("matches the exhaustive path oracle", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta.bestPrize).toBe(bruteForce(task));
    });

    it("returns a path that respects the budget and earns the reported prize", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta.bestLength as number).toBeLessThanOrEqual(task.budget);
        const visited = final.meta.visited as string[];
        const earned = visited.reduce((sum, v) => sum + (task.prizes[v] ?? 0), 0);
        expect(earned).toBe(final.meta.bestPrize);
        expect(visited[0]).toBe(task.start);
        expect(visited[visited.length - 1]).toBe(task.end);
        const adjacent = new Set(
            task.edges.map(([a, b]) => `${a}|${b}`).concat(task.edges.map(([a, b]) => `${b}|${a}`)),
        );
        for (let i = 0; i + 1 < visited.length; i += 1) {
            expect(adjacent.has(`${visited[i]}|${visited[i + 1]}`)).toBe(true);
        }
    });

    it("emits well-formed graph frames with sequential step numbers", () => {
        const frames = drain();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(7);
        });
    });

    it("terminates and is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
