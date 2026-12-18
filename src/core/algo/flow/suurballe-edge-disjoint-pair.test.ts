/**
 * suurballe-edge-disjoint-pair.test.ts – Min-cost 2-unit flow oracle, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./suurballe-edge-disjoint-pair";

interface Input {
    vertices: string[];
    edges: Array<[string, string, number]>;
    source: string;
    sink: string;
}

/** Independent oracle: min-cost flow of two units with unit edge capacities. */
function minCostTwoPaths(input: Input): number {
    const arcs: Array<{ u: string; v: string; cap: number; cost: number }> = [];
    for (const [u, v, w] of input.edges) {
        arcs.push({ u, v, cap: 1, cost: w });
        arcs.push({ u: v, v: u, cap: 0, cost: -w });
    }
    let flow = 0;
    let total = 0;
    while (flow < 2) {
        const dist = new Map<string, number>(input.vertices.map((v) => [v, Infinity]));
        dist.set(input.source, 0);
        const prev = new Map<string, number>();
        for (let iteration = 0; iteration < input.vertices.length - 1; iteration += 1) {
            let changed = false;
            arcs.forEach((arc, index) => {
                if (arc.cap <= 0) return;
                const du = dist.get(arc.u) ?? Infinity;
                if (du !== Infinity && du + arc.cost < (dist.get(arc.v) ?? Infinity)) {
                    dist.set(arc.v, du + arc.cost);
                    prev.set(arc.v, index);
                    changed = true;
                }
            });
            if (!changed) break;
        }
        const shortest = dist.get(input.sink) ?? Infinity;
        if (shortest === Infinity) return -1;
        let amount = 2 - flow;
        let cursor = input.sink;
        while (cursor !== input.source) {
            const index = prev.get(cursor) as number;
            const arc = arcs[index]!;
            amount = Math.min(amount, arc.cap);
            cursor = arc.u;
        }
        cursor = input.sink;
        while (cursor !== input.source) {
            const index = prev.get(cursor) as number;
            const arc = arcs[index]!;
            arc.cap -= amount;
            arcs[index ^ 1]!.cap += amount;
            cursor = arc.u;
        }
        flow += amount;
        total += amount * shortest;
    }
    return total;
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("Suurballe Edge-Disjoint Pair", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("matches the min-cost two-path oracle", () => {
        const inputs: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["0", "1", "2", "3"],
                edges: [
                    ["0", "1", 1],
                    ["1", "3", 1],
                    ["0", "2", 1],
                    ["2", "3", 2],
                    ["1", "2", 1],
                ],
                source: "0",
                sink: "3",
            },
        ];
        for (const input of inputs) {
            expect(finalMeta(input).totalLength).toBe(minCostTwoPaths(input));
        }
    });
    it("reports no pair when only one path exists", () => {
        const meta = finalMeta({
            vertices: ["0", "1"],
            edges: [["0", "1", 3]],
            source: "0",
            sink: "1",
        });
        expect(meta.totalLength).toBe(-1);
    });
    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
