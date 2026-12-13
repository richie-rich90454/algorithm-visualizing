/**
 * picard-queyranne-min-cuts.test.ts – Oracle checks against exhaustive cuts.
 *
 * The oracle enumerates every subset of vertices that contains the source and
 * excludes the sink, sums the capacity of edges leaving it, and keeps the
 * subsets attaining the minimum. No residual-graph reasoning is reused.
 */

import { describe, expect, it } from "vitest";
import picard from "./picard-queyranne-min-cuts";
import type { VisualFrame } from "@/types";

interface Input {
    vertices: string[];
    edges: Array<[string, string, number]>;
    source: string;
    sink: string;
}

const input = picard.defaultInput as Input;

const frames = (): VisualFrame[] => [...picard.run(picard.defaultInput)];

const bruteForceMinCuts = (): { capacity: number; cuts: string[] } => {
    const { vertices, edges, source, sink } = input;
    const others = vertices.filter((vertex) => vertex !== source && vertex !== sink);
    let capacity = Infinity;
    const cuts: string[] = [];
    for (let mask = 0; mask < 1 << others.length; mask += 1) {
        const side = new Set([source]);
        others.forEach((vertex, index) => {
            if ((mask & (1 << index)) !== 0) {
                side.add(vertex);
            }
        });
        let value = 0;
        for (const [u, v, cap] of edges) {
            if (side.has(u) && !side.has(v)) {
                value += cap;
            }
        }
        const name = vertices.filter((vertex) => side.has(vertex)).join(",");
        if (value < capacity) {
            capacity = value;
            cuts.length = 0;
            cuts.push(name);
        } else if (value === capacity) {
            cuts.push(name);
        }
    }
    return { capacity, cuts };
};

describe("Picard-Queyranne minimum cuts", () => {
    it("yields well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        for (const frame of list) {
            expect(typeof frame.stepNumber).toBe("number");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.meta).toBe("object");
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(picard.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        const total = picard.pseudocode?.length ?? 0;
        expect(total).toBeGreaterThanOrEqual(5);
        expect(total).toBeLessThanOrEqual(12);
        for (let line = 0; line < total; line += 1) {
            expect(used.has(line), `line ${line} unreferenced`).toBe(true);
        }
    });

    it("enumerates exactly the minimum cuts found by brute force", () => {
        const oracle = bruteForceMinCuts();
        const final = frames()[frames().length - 1] as VisualFrame;
        expect(final.meta.maxFlow).toBe(oracle.capacity);
        const found = final.meta.minCuts as string[];
        expect([...found].sort()).toEqual([...oracle.cuts].sort());
    });

    it("reports the brute-force capacity on every cut frame", () => {
        const oracle = bruteForceMinCuts();
        const cutFrames = frames().filter((frame) => frame.meta.capacity !== undefined);
        expect(cutFrames.length).toBe(oracle.cuts.length);
        for (const frame of cutFrames) {
            expect(frame.meta.capacity).toBe(oracle.capacity);
            expect(frame.meta.maxFlow).toBe(oracle.capacity);
        }
    });

    it("agrees with the oracle on a single-source single-sink chain", () => {
        const chain = {
            vertices: ["S", "M", "T"],
            edges: [
                ["S", "M", 4],
                ["M", "T", 4],
            ] as Array<[string, string, number]>,
            source: "S",
            sink: "T",
        };
        const list = [...picard.run(chain)];
        const final = list[list.length - 1] as VisualFrame;
        expect(final.meta.maxFlow).toBe(4);
        expect(final.meta.minCuts).toEqual(["S", "S,M"]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates on a disconnected network", () => {
        const list = [
            ...picard.run({
                vertices: ["S", "T"],
                edges: [],
                source: "S",
                sink: "T",
            }),
        ];
        const final = list[list.length - 1] as VisualFrame;
        expect(final.meta.maxFlow).toBe(0);
        expect(list.length).toBeGreaterThan(0);
    });
});
