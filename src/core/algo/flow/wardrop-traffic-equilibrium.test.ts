/**
 * wardrop-traffic-equilibrium.test.ts – Compares Frank-Wolfe against a bisection
 * oracle on the two-route network.
 */

import { describe, expect, it } from "vitest";
import wardrop from "./wardrop-traffic-equilibrium";
import type { VisualFrame } from "@/types";

function collect(input: unknown = wardrop.defaultInput): VisualFrame[] {
    return [...wardrop.run(input)];
}

function cost(edge: [string, string, number, number], flow: number): number {
    return edge[2] * (1 + 0.15 * (flow / edge[3]) ** 4);
}

function bisectionEquilibrium(): number {
    const task = wardrop.defaultInput as {
        edges: Array<[string, string, number, number]>;
        demand: number;
    };
    const [first, second] = task.edges;
    if (!first || !second) {
        return 0;
    }
    const demand = task.demand;
    let low = 0;
    let high = demand;
    for (let i = 0; i < 100; i += 1) {
        const mid = (low + high) / 2;
        if (cost(first, mid) < cost(second, demand - mid)) {
            low = mid;
        } else {
            high = mid;
        }
    }
    return (low + high) / 2;
}

describe("WardropTrafficEquilibrium", () => {
    const frames = collect();

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(wardrop.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            (wardrop.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("converges to the two-route equilibrium", () => {
        const expected = bisectionEquilibrium();
        const last = frames[frames.length - 1] as VisualFrame;
        const flows = String(last.meta.equilibriumFlows).split(",").map(Number);
        expect(Math.abs((flows[0] ?? 0) - expected)).toBeLessThan(0.2);
        expect(Number(last.meta.wardropGap)).toBeLessThan(0.1);
    });

    it("terminates and is deterministic", () => {
        const again = collect();
        expect(JSON.stringify(again)).toBe(JSON.stringify(frames));
        expect(frames.length).toBeGreaterThan(1);
    });
});
