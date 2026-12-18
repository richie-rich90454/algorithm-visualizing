/**
 * min-cost-max-flow.test.ts – Minimum viable test plus an exhaustive
 * min-cost max-flow oracle on the default network.
 */

import { describe, expect, it } from "vitest";
import minCostMaxFlow from "./min-cost-max-flow";

type Input = {
    edges: Array<[string, string, number, number]>;
    vertices: string[];
    source: string;
    sink: string;
};

/** Independent oracle: enumerate every integer flow, keep max value / min cost. */
function brute(input: Input): { value: number; cost: number } {
    const m = input.edges.length;
    const current = new Array<number>(m).fill(0);
    let bestValue = 0;
    let bestCost = 0;
    const visit = (i: number): void => {
        if (i === m) {
            const net = new Map<string, number>(input.vertices.map((v) => [v, 0]));
            let cost = 0;
            input.edges.forEach(([u, v, , c], e) => {
                const amount = current[e] ?? 0;
                net.set(u, (net.get(u) ?? 0) - amount);
                net.set(v, (net.get(v) ?? 0) + amount);
                cost += amount * c;
            });
            for (const v of input.vertices) {
                if (v !== input.source && v !== input.sink && (net.get(v) ?? 0) !== 0) return;
            }
            const value = -(net.get(input.source) ?? 0);
            if (value < 0 || value !== (net.get(input.sink) ?? 0)) return;
            if (value > bestValue || (value === bestValue && cost < bestCost)) {
                bestValue = value;
                bestCost = cost;
            }
            return;
        }
        const cap = input.edges[i]?.[2] ?? 0;
        for (let amount = 0; amount <= cap; amount += 1) {
            current[i] = amount;
            visit(i + 1);
        }
    };
    visit(0);
    return { value: bestValue, cost: bestCost };
}

describe("MinCostMaxFlow", () => {
    it("yields at least one frame", () => {
        const generator = minCostMaxFlow.run(minCostMaxFlow.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = minCostMaxFlow.run(minCostMaxFlow.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the exhaustive minimum-cost maximum flow", () => {
        const input = minCostMaxFlow.defaultInput as Input;
        const expected = brute(input);
        const frames = [...minCostMaxFlow.run(minCostMaxFlow.defaultInput)];
        const last = frames[frames.length - 1]!;
        expect(last.meta["flow"]).toBe(expected.value);
        expect(last.meta["cost"]).toBe(expected.cost);
    });
});
