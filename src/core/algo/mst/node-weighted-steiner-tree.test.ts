/**
 * node-weighted-steiner-tree.test.ts – Exhaustive subset oracle and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import nodeWeightedSteiner from "./node-weighted-steiner-tree";

interface Task {
    vertices: string[];
    edges: Array<[string, string]>;
    nodeCosts: Record<string, number>;
    terminals: string[];
}

const task = nodeWeightedSteiner.defaultInput as Task;

/** Cheapest connected vertex subset containing every terminal, by enumeration. */
function bruteForce(input: Task): number {
    const index = new Map(input.vertices.map((v, i) => [v, i]));
    const n = input.vertices.length;
    const adjacency = new Map<number, number[]>(input.vertices.map((_, i) => [i, []]));
    for (const [a, b] of input.edges) {
        const ia = index.get(a) as number;
        const ib = index.get(b) as number;
        adjacency.get(ia)?.push(ib);
        adjacency.get(ib)?.push(ia);
    }
    const terminalIndices = input.terminals.map((t) => index.get(t) as number);
    let best = Infinity;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        if (!terminalIndices.every((t) => (mask & (1 << t)) !== 0)) {
            continue;
        }
        const members = input.vertices.map((_, i) => i).filter((i) => (mask & (1 << i)) !== 0);
        if (members.length === 0) {
            continue;
        }
        const seen = new Set<number>([members[0] as number]);
        const queue = [members[0] as number];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            for (const v of adjacency.get(u) ?? []) {
                if ((mask & (1 << v)) !== 0 && !seen.has(v)) {
                    seen.add(v);
                    queue.push(v);
                }
            }
        }
        if (seen.size !== members.length) {
            continue;
        }
        const total = members.reduce(
            (sum, i) => sum + (input.nodeCosts[input.vertices[i] as string] ?? 0),
            0,
        );
        best = Math.min(best, total);
    }
    return best;
}

/** Drain the generator, failing loudly if it never stops. */
function drain(): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of nodeWeightedSteiner.run(nodeWeightedSteiner.defaultInput)) {
        frames.push(frame);
        if (frames.length > 5000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("NodeWeightedSteinerTree", () => {
    it("matches the exhaustive subset oracle", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta.cost).toBe(bruteForce(task));
    });

    it("emits well-formed graph frames with sequential step numbers", () => {
        const frames = drain();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(7);
        });
    });

    it("terminates on the default input", () => {
        expect(() => drain()).not.toThrow();
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
