/**
 * zkw-min-cost-flow.test.ts - Independent Bellman-Ford successive-shortest-path
 * oracle, frame contract, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./zkw-min-cost-flow";

type Edge = [string, string, number, number];
interface Network {
    vertices: string[];
    edges: Edge[];
    source: string;
    sink: string;
}

function oracle(input: Network): { flow: number; cost: number } {
    const index = new Map(input.vertices.map((v, i) => [v, i]));
    const n = input.vertices.length;
    const s = index.get(input.source) ?? 0;
    const t = index.get(input.sink) ?? n - 1;
    const graph: Array<Array<{ to: number; cap: number; cost: number; rev: number }>> = input.vertices.map(
        () => [],
    );
    for (const [from, to, cap, cost] of input.edges) {
        const u = index.get(from)!;
        const v = index.get(to)!;
        const a = { to: v, cap, cost, rev: graph[v]!.length };
        const b = { to: u, cap: 0, cost: -cost, rev: graph[u]!.length };
        graph[u]!.push(a);
        graph[v]!.push(b);
    }
    let flow = 0;
    let cost = 0;
    for (;;) {
        const dist = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
        const parentV = new Array<number>(n).fill(-1);
        const parentE = new Array<number>(n).fill(-1);
        dist[s] = 0;
        for (let round = 0; round < n - 1; round += 1) {
            for (let u = 0; u < n; u += 1) {
                if (dist[u] === Number.POSITIVE_INFINITY) continue;
                graph[u]!.forEach((edge, e) => {
                    if (edge.cap > 0 && dist[u]! + edge.cost < dist[edge.to]!) {
                        dist[edge.to] = dist[u]! + edge.cost;
                        parentV[edge.to] = u;
                        parentE[edge.to] = e;
                    }
                });
            }
        }
        if (dist[t] === Number.POSITIVE_INFINITY) break;
        let push = Number.POSITIVE_INFINITY;
        for (let v = t; v !== s; v = parentV[v]!) {
            push = Math.min(push, graph[parentV[v]!]![parentE[v]!]!.cap);
        }
        for (let v = t; v !== s; v = parentV[v]!) {
            const edge = graph[parentV[v]!]![parentE[v]!]!;
            edge.cap -= push;
            graph[v]![edge.rev]!.cap += push;
        }
        flow += push;
        cost += push * dist[t]!;
    }
    return { flow, cost };
}

function finalFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

describe("ZKW Min-Cost Flow", () => {
    const input = mod.defaultInput as Network;

    it("matches the independent shortest-path oracle", () => {
        const expected = oracle(input);
        const last = finalFrame(input);
        expect(last.meta["flow"]).toBe(expected.flow);
        expect(last.meta["cost"]).toBe(expected.cost);
    });

    it("matches the oracle on a network with a cheaper detour", () => {
        const alternate: Network = {
            vertices: ["S", "A", "B", "T"],
            edges: [
                ["S", "A", 3, 4],
                ["S", "B", 3, 1],
                ["A", "B", 3, 1],
                ["A", "T", 2, 1],
                ["B", "T", 3, 5],
            ],
            source: "S",
            sink: "T",
        };
        const expected = oracle(alternate);
        const last = finalFrame(alternate);
        expect(last.meta["flow"]).toBe(expected.flow);
        expect(last.meta["cost"]).toBe(expected.cost);
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(typeof frame.meta).toBe("object");
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
