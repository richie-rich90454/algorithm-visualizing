/** earliest-arrival-flow.test.ts - time-expanded max-flow oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./earliest-arrival-flow";
import type { VisualFrame } from "@/types";

const framesOf = (input: unknown): VisualFrame[] => [...mod.run(input)];

const curveOf = (frames: VisualFrame[]): number[] =>
    ((frames[frames.length - 1]?.meta["curve"] as number[] | undefined) ?? []).slice();

const checkFrames = (frames: VisualFrame[], requireAllLines = false): void => {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("graph");
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        expect([...referenced].sort((a, b) => a - b)).toEqual(Array.from({ length: lines }, (_, i) => i));
    }
};

/** Maximum flow in the time-expanded network is the dynamic max flow oracle. */
const timeExpandedMaxFlow = (
    vertices: string[],
    edges: Array<[string, string, number, number]>,
    source: string,
    sink: string,
    horizon: number,
): number => {
    const index = new Map<string, number>();
    let count = 0;
    for (let time = 0; time <= horizon; time += 1) {
        for (const v of vertices) index.set(`${v}|${time}`, count++);
    }
    const superSource = count++;
    const superSink = count++;
    const to: number[] = [];
    const cap: number[] = [];
    const adj: number[][] = Array.from({ length: count }, () => []);
    const add = (u: number, v: number, c: number): void => {
        adj[u]?.push(to.length);
        to.push(v);
        cap.push(c);
        adj[v]?.push(to.length);
        to.push(u);
        cap.push(0);
    };
    const INF = 1e9;
    for (const [u, v, c, time] of edges) {
        for (let tau = 0; tau + time <= horizon; tau += 1) {
            add(index.get(`${u}|${tau}`) as number, index.get(`${v}|${tau + time}`) as number, c);
        }
    }
    for (let time = 0; time < horizon; time += 1) {
        for (const v of vertices) {
            add(index.get(`${v}|${time}`) as number, index.get(`${v}|${time + 1}`) as number, INF);
        }
    }
    add(superSource, index.get(`${source}|0`) as number, INF);
    for (let time = 0; time <= horizon; time += 1) add(index.get(`${sink}|${time}`) as number, superSink, INF);
    let total = 0;
    for (;;) {
        const parentEdge = new Array<number>(count).fill(-1);
        const queue = [superSource];
        parentEdge[superSource] = -2;
        while (queue.length > 0 && parentEdge[superSink] === -1) {
            const u = queue.shift() as number;
            for (const e of adj[u] ?? []) {
                const v = to[e] as number;
                if ((cap[e] as number) > 0 && parentEdge[v] === -1) {
                    parentEdge[v] = e;
                    queue.push(v);
                }
            }
        }
        if (parentEdge[superSink] === -1) break;
        let bottleneck = Infinity;
        for (let v = superSink; v !== superSource; ) {
            const e = parentEdge[v] as number;
            bottleneck = Math.min(bottleneck, cap[e] as number);
            v = to[e ^ 1] as number;
        }
        for (let v = superSink; v !== superSource; ) {
            const e = parentEdge[v] as number;
            cap[e] = (cap[e] as number) - bottleneck;
            cap[e ^ 1] = (cap[e ^ 1] as number) + bottleneck;
            v = to[e ^ 1] as number;
        }
        total += bottleneck;
    }
    return total;
};

const defaultEdges: Array<[string, string, number, number]> = [
    ["S", "A", 2, 1],
    ["S", "B", 1, 2],
    ["A", "B", 1, 1],
    ["A", "T", 1, 2],
    ["B", "T", 2, 1],
];

describe("Earliest Arrival Flow", () => {
    it("matches time-expanded max flow at every horizon", () => {
        const input = mod.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number, number]>;
            source: string;
            sink: string;
            horizons: number[];
        };
        const frames = framesOf(input);
        checkFrames(frames, true);
        const curve = curveOf(frames);
        expect(curve).toEqual(input.horizons.map((h) => timeExpandedMaxFlow(input.vertices, input.edges, input.source, input.sink, h)));
    });

    it("matches the oracle on randomized small networks", () => {
        let seed = 20260611;
        const rand = (): number => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const vertices = ["S", "A", "B", "T"];
            const edges: Array<[string, string, number, number]> = [];
            for (const [u, v] of [
                ["S", "A"],
                ["S", "B"],
                ["A", "B"],
                ["A", "T"],
                ["B", "T"],
            ]) {
                if (rand() < 0.8) edges.push([u as string, v as string, 1 + Math.floor(rand() * 2), 1 + Math.floor(rand() * 2)]);
            }
            const horizons = [2, 3, 4];
            const frames = framesOf({ vertices, edges, source: "S", sink: "T", horizons });
            checkFrames(frames);
            expect(curveOf(frames)).toEqual(horizons.map((h) => timeExpandedMaxFlow(vertices, edges, "S", "T", h)));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify(framesOf(mod.defaultInput))).toBe(JSON.stringify(framesOf(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
