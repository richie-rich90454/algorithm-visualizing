/**
 * maximum-flow-with-vertex-capacities.test.ts - Compares the flow value with
 * the minimum cut of the split network found by exhaustive cut enumeration.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-flow-with-vertex-capacities";

function minSplitCut(
    vertices: string[],
    edges: Array<[string, string, number]>,
    caps: Record<string, number>,
    source: string,
    sink: string,
): number {
    const big =
        edges.reduce((sum, [, , capacity]) => sum + capacity, 0) +
        Object.values(caps).reduce((sum, capacity) => sum + capacity, 0) +
        1;
    const capOf = (vertex: string): number => caps[vertex] ?? big;
    const capacity = new Map<string, number>();
    const add = (a: string, b: string, amount: number): void => {
        capacity.set(`${a}→${b}`, (capacity.get(`${a}→${b}`) ?? 0) + amount);
    };
    for (const vertex of vertices) add(`${vertex}#in`, `${vertex}#out`, capOf(vertex));
    for (const [u, v, c] of edges) add(`${u}#out`, `${v}#in`, c);

    const nodes = vertices.flatMap((vertex) => [`${vertex}#in`, `${vertex}#out`]);
    const start = `${source}#out`;
    const target = `${sink}#in`;
    const others = nodes.filter((node) => node !== start && node !== target);
    let best = Infinity;
    for (let mask = 0; mask < 1 << others.length; mask += 1) {
        const side = new Set<string>([start]);
        others.forEach((node, index) => {
            if ((mask & (1 << index)) !== 0) side.add(node);
        });
        let cut = 0;
        for (const [key, value] of capacity) {
            const [a, b] = key.split("→") as [string, string];
            if (side.has(a) && !side.has(b)) cut += value;
        }
        if (cut < best) best = cut;
    }
    return best;
}

describe("Maximum Flow with Vertex Capacities", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("matches the exhaustive split-network min cut on the default network", () => {
        const task = mod.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
            nodeCaps: Record<string, number>;
            source: string;
            sink: string;
        };
        const frames = [...mod.run(mod.defaultInput)];
        const flow = Number(frames[frames.length - 1]?.meta.flow);
        expect(flow).toBe(
            minSplitCut(task.vertices, task.edges, task.nodeCaps, task.source, task.sink),
        );
    });

    it("matches the min cut on random networks", () => {
        let state = 13579;
        const random = (): number => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0x100000000;
        };
        for (let trial = 0; trial < 18; trial += 1) {
            const vertices = ["S", "A", "B", "C", "T"];
            const edges: Array<[string, string, number]> = [];
            for (const u of vertices) {
                for (const v of vertices) {
                    if (u === v) continue;
                    if (random() < 0.28) edges.push([u, v, 1 + Math.floor(random() * 4)]);
                }
            }
            const nodeCaps: Record<string, number> = {
                A: 1 + Math.floor(random() * 3),
                B: 1 + Math.floor(random() * 3),
                C: 1 + Math.floor(random() * 3),
            };
            const frames = [...mod.run({ vertices, edges, nodeCaps, source: "S", sink: "T" })];
            const flow = Number(frames[frames.length - 1]?.meta.flow);
            expect(flow, `trial ${trial}`).toBe(minSplitCut(vertices, edges, nodeCaps, "S", "T"));
        }
    });

    it("conserves flow at every vertex", () => {
        const task = mod.defaultInput as { edges: Array<[string, string, number]> };
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        const balance = new Map<string, number>();
        task.edges.forEach(([u, v], index) => {
            const label = last?.edges[index]?.label ?? "0/0";
            const flow = Number(label.split("/")[0]);
            balance.set(u, (balance.get(u) ?? 0) + flow);
            balance.set(v, (balance.get(v) ?? 0) - flow);
        });
        expect(balance.get("S")).toBeGreaterThan(0);
        expect(balance.get("T")).toBe(-(balance.get("S") ?? 0));
        for (const vertex of ["A", "B", "C"]) {
            expect(balance.get(vertex) ?? 0).toBe(0);
        }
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
