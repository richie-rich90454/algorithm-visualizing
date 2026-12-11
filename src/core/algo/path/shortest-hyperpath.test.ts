/**
 * shortest-hyperpath.test.ts – Fixed-point relaxation oracle and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import shortestHyperpath from "./shortest-hyperpath";

interface Hyperedge {
    tail: string[];
    head: string;
    weight: number;
}
interface Task {
    vertices: string[];
    hyperedges: Hyperedge[];
}

const task = shortestHyperpath.defaultInput as Task;

/** Independent Bellman-Ford style relaxation to the least fixed point. */
function oracle(input: Task): Map<string, number> {
    const dist = new Map<string, number>(input.vertices.map((v) => [v, Infinity]));
    for (let iteration = 0; iteration <= input.vertices.length; iteration += 1) {
        for (const hyperedge of input.hyperedges) {
            if (hyperedge.tail.some((tail) => (dist.get(tail) ?? Infinity) === Infinity)) {
                continue;
            }
            const candidate =
                hyperedge.weight +
                hyperedge.tail.reduce((sum, tail) => sum + (dist.get(tail) ?? 0), 0);
            if (candidate < (dist.get(hyperedge.head) ?? Infinity)) {
                dist.set(hyperedge.head, candidate);
            }
        }
    }
    return dist;
}

/** Drain the generator, failing loudly if it never stops. */
function drain(): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of shortestHyperpath.run(shortestHyperpath.defaultInput)) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("ShortestHyperpath", () => {
    it("matches the fixed-point oracle", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        const expected = oracle(task);
        const reported = final.meta.distances as Record<string, number | null>;
        for (const vertex of task.vertices) {
            const value = expected.get(vertex) ?? Infinity;
            expect(reported[vertex]).toBe(value === Infinity ? null : value);
        }
    });

    it("leaves no hyperedge improvable at the end", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        const reported = final.meta.distances as Record<string, number | null>;
        const get = (v: string): number => reported[v] ?? Infinity;
        for (const hyperedge of task.hyperedges) {
            if (hyperedge.tail.some((tail) => get(tail) === Infinity)) {
                continue;
            }
            const candidate =
                hyperedge.weight + hyperedge.tail.reduce((sum, tail) => sum + get(tail), 0);
            expect(get(hyperedge.head)).toBeLessThanOrEqual(candidate);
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
