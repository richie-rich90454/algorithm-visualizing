/**
 * temporally-repeated-flow.test.ts – Time-expanded oracle and shape tests.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import temporallyRepeatedFlow from "./temporally-repeated-flow";

interface DynamicInput {
    vertices: string[];
    edges: Array<[string, string, number, number]>;
    source: string;
    sink: string;
    horizon: number;
}

/**
 * Independent oracle: build the time-expanded network (waiting allowed) and
 * run a plain Edmonds-Karp maximum flow on it.
 */
function timeExpandedMaxFlow(input: DynamicInput): number {
    const { vertices, edges, source, sink, horizon } = input;
    const nodes: string[] = [];
    for (const vertex of vertices) {
        for (let t = 0; t <= horizon; t += 1) {
            nodes.push(`${vertex}@${t}`);
        }
    }
    const id = (vertex: string, t: number): number => vertices.indexOf(vertex) * (horizon + 1) + t;
    const capacity: number[][] = Array.from({ length: nodes.length }, () =>
        Array.from({ length: nodes.length }, () => 0),
    );
    const add = (a: number, b: number, cap: number): void => {
        capacity[a]![b] = (capacity[a]![b] ?? 0) + cap;
    };
    for (const vertex of vertices) {
        for (let t = 0; t < horizon; t += 1) {
            add(id(vertex, t), id(vertex, t + 1), 1_000_000);
        }
    }
    for (const [u, v, cap, time] of edges) {
        for (let t = 0; t + time <= horizon; t += 1) {
            add(id(u, t), id(v, t + time), cap);
        }
    }
    const s = id(source, 0);
    const t = id(sink, horizon);
    let total = 0;
    for (;;) {
        const parent = new Array<number>(nodes.length).fill(-1);
        parent[s] = s;
        const queue = [s];
        while (queue.length > 0 && parent[t] === -1) {
            const u = queue.shift() as number;
            for (let v = 0; v < nodes.length; v += 1) {
                if (parent[v] === -1 && (capacity[u]?.[v] ?? 0) > 0) {
                    parent[v] = u;
                    queue.push(v);
                }
            }
        }
        if (parent[t] === -1) {
            break;
        }
        let bottleneck = Infinity;
        for (let v = t; v !== s; v = parent[v] as number) {
            bottleneck = Math.min(bottleneck, capacity[parent[v] as number]?.[v] ?? 0);
        }
        for (let v = t; v !== s; v = parent[v] as number) {
            const u = parent[v] as number;
            capacity[u]![v] = (capacity[u]?.[v] ?? 0) - bottleneck;
            capacity[v]![u] = (capacity[v]?.[u] ?? 0) + bottleneck;
        }
        total += bottleneck;
    }
    return total;
}

function collectFrames(input: DynamicInput): VisualFrame[] {
    return [...temporallyRepeatedFlow.run(input)];
}

describe("TemporallyRepeatedFlow", () => {
    const inputs: DynamicInput[] = [
        temporallyRepeatedFlow.defaultInput as DynamicInput,
        {
            vertices: ["S", "A", "B", "C", "T"],
            edges: [
                ["S", "A", 3, 1],
                ["S", "C", 1, 2],
                ["A", "B", 2, 1],
                ["A", "T", 1, 3],
                ["B", "C", 1, 1],
                ["B", "T", 2, 1],
                ["C", "T", 2, 1],
            ],
            source: "S",
            sink: "T",
            horizon: 6,
        },
    ];

    it("delivers the time-expanded maximum flow", () => {
        for (const input of inputs) {
            const frames = collectFrames(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.total).toBe(timeExpandedMaxFlow(input));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collectFrames(inputs[0] as DynamicInput);
        const pseudocodeLength = temporallyRepeatedFlow.pseudocode?.length ?? 0;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(temporallyRepeatedFlow.visualType);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudocodeLength);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(typeof edge.label).toBe("string");
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            Array.from({ length: pseudocodeLength }, (_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collectFrames(inputs[0] as DynamicInput);
        const second = collectFrames(inputs[0] as DynamicInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
