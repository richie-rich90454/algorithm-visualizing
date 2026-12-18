/**
 * bellman-ford.test.ts – Floyd-Warshall oracle and negative-cycle detection.
 */

import { describe, expect, it } from "vitest";
import bellmanFord from "./bellman-ford";

interface Input {
    graph: Record<string, Array<[string, number]>>;
    start: string;
    target: string;
}

/** Independent oracle: Floyd-Warshall over the full vertex set. */
function floydWarshall(input: Input): { dist: Map<string, number>; negativeCycle: boolean } {
    const vertices = [
        ...new Set([
            ...Object.keys(input.graph),
            ...Object.values(input.graph).flatMap((pairs) => pairs.map(([v]) => v)),
            input.start,
            input.target,
        ]),
    ];
    const d = new Map<string, Map<string, number>>(
        vertices.map((u) => [
            u,
            new Map<string, number>(vertices.map((v) => [v, u === v ? 0 : Infinity])),
        ]),
    );
    for (const [u, pairs] of Object.entries(input.graph)) {
        for (const [v, w] of pairs) {
            d.get(u)?.set(v, Math.min(d.get(u)?.get(v) ?? Infinity, w));
        }
    }
    for (const k of vertices) {
        for (const i of vertices) {
            for (const j of vertices) {
                const via = (d.get(i)?.get(k) ?? Infinity) + (d.get(k)?.get(j) ?? Infinity);
                if (via < (d.get(i)?.get(j) ?? Infinity)) d.get(i)?.set(j, via);
            }
        }
    }
    const negativeCycle = vertices.some((v) => (d.get(v)?.get(v) ?? 0) < 0);
    return {
        dist: new Map(vertices.map((v) => [v, d.get(input.start)?.get(v) ?? Infinity])),
        negativeCycle,
    };
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...bellmanFord.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("BellmanFord", () => {
    it("yields at least one frame", () => {
        const generator = bellmanFord.run(bellmanFord.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = bellmanFord.run(bellmanFord.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the hand-computed A→F distance 4 via A-B-C-E-F", () => {
        const frames = [...bellmanFord.run(bellmanFord.defaultInput)];
        const last = frames.at(-1)!;
        expect(last.meta?.distance).toBe(4);
        expect(last.meta?.path).toBe("A→B→C→E→F");
        expect(last.meta?.negativeCycle).toBe(false);
    });

    it("matches Floyd-Warshall on negative-weight graphs", () => {
        const inputs: Input[] = [
            bellmanFord.defaultInput as Input,
            {
                graph: {
                    A: [["B", 2]],
                    B: [["C", -5]],
                    C: [["D", 1]],
                    D: [["B", 1]],
                },
                start: "A",
                target: "D",
            },
        ];
        for (const input of inputs) {
            const oracle = floydWarshall(input);
            const meta = finalMeta(input);
            expect(meta.negativeCycle).toBe(oracle.negativeCycle);
            if (!oracle.negativeCycle) {
                expect(meta.distance).toBe(oracle.dist.get(input.target));
            }
        }
    });

    it("detects a reachable negative cycle", () => {
        const input: Input = {
            graph: {
                A: [["B", 1]],
                B: [["C", -2]],
                C: [["B", -1]],
            },
            start: "A",
            target: "C",
        };
        expect(finalMeta(input).negativeCycle).toBe(true);
    });
});
