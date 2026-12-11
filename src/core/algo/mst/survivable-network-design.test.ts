/**
 * survivable-network-design.test.ts – Feasibility oracle and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import survivable from "./survivable-network-design";

type Edge = [string, string, number];
interface Task {
    vertices: string[];
    edges: Edge[];
    requirements: Array<[string, string, number]>;
}

const task = survivable.defaultInput as Task;

/** Independent Edmonds-Karp max flow on an undirected unit-capacity subgraph. */
function maxFlowValue(chosen: Edge[], source: string, sink: string): number {
    const residual = new Map<string, number>();
    const adjacency = new Map<string, Set<string>>();
    const add = (u: string, v: string): void => {
        residual.set(`${u}>${v}`, (residual.get(`${u}>${v}`) ?? 0) + 1);
        if (!adjacency.has(u)) {
            adjacency.set(u, new Set());
        }
        adjacency.get(u)?.add(v);
    };
    for (const [a, b] of chosen) {
        add(a, b);
        add(b, a);
    }
    let value = 0;
    for (;;) {
        const prev = new Map<string, string>();
        const queue = [source];
        prev.set(source, "");
        while (queue.length > 0) {
            const u = queue.shift() as string;
            if (u === sink) {
                break;
            }
            for (const v of adjacency.get(u) ?? []) {
                if (!prev.has(v) && (residual.get(`${u}>${v}`) ?? 0) > 0) {
                    prev.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!prev.has(sink)) {
            break;
        }
        let cursor = sink;
        while (cursor !== source) {
            const u = prev.get(cursor) as string;
            residual.set(`${u}>${cursor}`, (residual.get(`${u}>${cursor}`) ?? 0) - 1);
            residual.set(`${cursor}>${u}`, (residual.get(`${cursor}>${u}`) ?? 0) + 1);
            cursor = u;
        }
        value += 1;
    }
    return value;
}

/** Drain the generator, failing loudly if it never stops. */
function drain(): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of survivable.run(survivable.defaultInput)) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("SurvivableNetworkDesign", () => {
    it("meets every connectivity requirement", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta.feasible).toBe(true);
        const chosenLabels = final.meta.chosenEdges as string[];
        const chosen = task.edges.filter(([a, b]) => chosenLabels.includes(`${a}-${b}`));
        expect(chosen.length).toBe(chosenLabels.length);
        for (const [u, v, r] of task.requirements) {
            expect(maxFlowValue(chosen, u, v)).toBeGreaterThanOrEqual(r);
        }
    });

    it("reports the true cost of the chosen edges", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        const chosenLabels = final.meta.chosenEdges as string[];
        const cost = task.edges
            .filter(([a, b]) => chosenLabels.includes(`${a}-${b}`))
            .reduce((sum, [, , w]) => sum + w, 0);
        expect(final.meta.cost).toBe(cost);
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
