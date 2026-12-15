/**
 * generalized-max-flow.test.ts – Companion test for Generalized Maximum Flow.
 *
 * The oracles are independent of the module: a plain Edmonds-Karp for the
 * unit-gain case, and the generalized optimality certificate (flow feasibility
 * plus absence of a residual source-to-sink path with gain above 1).
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./generalized-max-flow";

type GainEdge = [string, string, number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function edmondsKarp(vertices: string[], edges: GainEdge[], source: string, sink: string): number {
    const residual = new Map<string, number>();
    for (const [u, v, capacity] of edges) {
        residual.set(`${u}|${v}`, (residual.get(`${u}|${v}`) ?? 0) + capacity);
        residual.set(`${v}|${u}`, residual.get(`${v}|${u}`) ?? 0);
    }
    let total = 0;
    for (;;) {
        const parent = new Map<string, string>();
        const queue = [source];
        parent.set(source, "");
        while (queue.length > 0 && !parent.has(sink)) {
            const u = queue.shift() as string;
            for (const v of vertices) {
                if (!parent.has(v) && (residual.get(`${u}|${v}`) ?? 0) > 0) {
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!parent.has(sink)) return total;
        let bottleneck = Infinity;
        for (let v = sink; v !== source; ) {
            const u = parent.get(v) as string;
            bottleneck = Math.min(bottleneck, residual.get(`${u}|${v}`) ?? 0);
            v = u;
        }
        for (let v = sink; v !== source; ) {
            const u = parent.get(v) as string;
            residual.set(`${u}|${v}`, (residual.get(`${u}|${v}`) ?? 0) - bottleneck);
            residual.set(`${v}|${u}`, (residual.get(`${v}|${u}`) ?? 0) + bottleneck);
            v = u;
        }
        total += bottleneck;
    }
}

describe("GeneralizedMaximumFlow", () => {
    it("emits well-formed frames that cover every pseudocode line", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        const pseudocode = mod.pseudocode ?? [];
        expect(pseudocode.length).toBeGreaterThanOrEqual(5);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudocode.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            frame.edges.forEach((edge) => {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            });
            expect(frame.description).not.toMatch(/TODO|FIXME|HACK|placeholder/i);
        });
        expect(lines.size).toBe(pseudocode.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect().map((frame) => `${frame.stepNumber}|${frame.codeLineNumber}|${frame.description}`);
        const second = collect().map((frame) => `${frame.stepNumber}|${frame.codeLineNumber}|${frame.description}`);
        expect(second).toEqual(first);
    });

    it("agrees with Edmonds-Karp when every gain is 1", () => {
        const vertices = ["S", "A", "B", "T"];
        const edges: GainEdge[] = [
            ["S", "A", 3, 1],
            ["S", "B", 2, 1],
            ["A", "B", 1, 1],
            ["A", "T", 2, 1],
            ["B", "T", 3, 1],
        ];
        const frames = collect({ vertices, edges, source: "S", sink: "T" });
        const last = frames[frames.length - 1];
        expect(last?.meta.maxValue).toBe(edmondsKarp(vertices, edges, "S", "T"));
    });

    it("returns a feasible flow with no residual path of gain above 1", () => {
        const input = mod.defaultInput as {
            vertices: string[];
            edges: GainEdge[];
            source: string;
            sink: string;
        };
        const frames = collect();
        const last = frames[frames.length - 1];
        const flows = (last?.meta.arcFlows ?? {}) as Record<string, number>;

        const flowOf = new Map<string, number>();
        for (const [u, v, capacity, gain] of input.edges) {
            const amount = flows[`${u}->${v}`] ?? 0;
            expect(amount).toBeGreaterThanOrEqual(-1e-9);
            expect(amount).toBeLessThanOrEqual(capacity + 1e-9);
            flowOf.set(`${u}->${v}`, amount);
            void gain;
        }

        // Conservation in delivered units at every intermediate vertex.
        const balance = new Map<string, number>();
        for (const [u, v, , gain] of input.edges) {
            const amount = flowOf.get(`${u}->${v}`) ?? 0;
            balance.set(v, (balance.get(v) ?? 0) + gain * amount);
            balance.set(u, (balance.get(u) ?? 0) - amount);
        }
        for (const vertex of input.vertices) {
            if (vertex === input.source || vertex === input.sink) continue;
            expect(Math.abs(balance.get(vertex) ?? 0)).toBeLessThan(1e-9);
        }

        // Optimality certificate: no residual source-to-sink path with gain > 1.
        const best = new Map<string, number>([[input.source, 1]]);
        for (let round = 0; round < input.vertices.length - 1; round += 1) {
            let changed = false;
            for (const [u, v, capacity, gain] of input.edges) {
                const amount = flowOf.get(`${u}->${v}`) ?? 0;
                if ((best.get(u) ?? 0) * gain > (best.get(v) ?? 0) + 1e-12 && amount < capacity - 1e-12) {
                    best.set(v, (best.get(u) as number) * gain);
                    changed = true;
                }
                if (amount > 1e-12 && (best.get(v) ?? 0) / gain > (best.get(u) ?? 0) + 1e-12) {
                    best.set(u, (best.get(v) as number) / gain);
                    changed = true;
                }
            }
            if (!changed) break;
        }
        expect(best.get(input.sink) ?? 0).toBeLessThanOrEqual(1 + 1e-9);
    });
});
