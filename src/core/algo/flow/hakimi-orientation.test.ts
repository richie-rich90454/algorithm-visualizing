/**
 * hakimi-orientation.test.ts – Oracle checks against exhaustive orientations.
 *
 * The oracle tries all 2^|E| orientations of the undirected graph and records
 * every out-degree vector that actually occurs. It never looks at the flow
 * network, so it is independent of the module's reasoning.
 */

import { describe, expect, it } from "vitest";
import hakimi from "./hakimi-orientation";
import type { VisualFrame } from "@/types";

interface Input {
    vertices: string[];
    edges: Array<[string, string]>;
    outDegrees: Record<string, number>;
}

const input = hakimi.defaultInput as Input;

const frames = (targets: Record<string, number> = input.outDegrees): VisualFrame[] => [
    ...hakimi.run({ ...input, outDegrees: targets }),
];

const finalFrame = (targets: Record<string, number> = input.outDegrees): VisualFrame => {
    const list = frames(targets);
    return list[list.length - 1] as VisualFrame;
};

const orientationFrame = (targets: Record<string, number>): VisualFrame => {
    const list = frames(targets);
    const found = list.find((frame) => frame.meta.orientation !== undefined);
    expect(found, "missing orientation frame").toBeDefined();
    return found as VisualFrame;
};

/** All out-degree vectors reachable by orienting the edges. */
const achievable = (): Map<string, number[]> => {
    const out = new Map<string, number[]>();
    for (let mask = 0; mask < 1 << input.edges.length; mask += 1) {
        const degrees: Record<string, number> = {};
        for (const vertex of input.vertices) {
            degrees[vertex] = 0;
        }
        input.edges.forEach(([u, v], index) => {
            const tail = (mask & (1 << index)) !== 0 ? u : v;
            degrees[tail] = (degrees[tail] ?? 0) + 1;
        });
        const key = input.vertices.map((vertex) => `${vertex}:${degrees[vertex]}`).join(",");
        out.set(key, input.vertices.map((vertex) => degrees[vertex] ?? 0));
    }
    return out;
};

describe("Hakimi orientation", () => {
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
            expect(frame.codeLineNumber).toBeLessThan(hakimi.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        const total = hakimi.pseudocode?.length ?? 0;
        expect(total).toBeGreaterThanOrEqual(5);
        expect(total).toBeLessThanOrEqual(12);
        for (let line = 0; line < total; line += 1) {
            expect(used.has(line), `line ${line} unreferenced`).toBe(true);
        }
    });

    it("orients every edge exactly once and meets the default targets", () => {
        const frame = orientationFrame(input.outDegrees);
        expect(frame.meta.feasible).toBe("yes");
        const orientation = frame.meta.orientation as string[];
        expect(orientation.length).toBe(input.edges.length);
        const used = new Set<string>();
        const degrees: Record<string, number> = {};
        for (const entry of orientation) {
            const [tail, head] = entry.split("→");
            const key = [tail, head].sort().join("-");
            expect(used.has(key), `edge ${key} oriented twice`).toBe(false);
            used.add(key);
            degrees[tail as string] = (degrees[tail as string] ?? 0) + 1;
        }
        for (const vertex of input.vertices) {
            expect(degrees[vertex] ?? 0).toBe(input.outDegrees[vertex]);
        }
    });

    it("agrees with brute force on every achievable out-degree vector", () => {
        const vectors = achievable();
        expect(vectors.size).toBeGreaterThan(1);
        for (const [key, degrees] of vectors) {
            const targets: Record<string, number> = {};
            input.vertices.forEach((vertex, index) => {
                targets[vertex] = degrees[index] ?? 0;
            });
            const frame = orientationFrame(targets);
            expect(frame.meta.feasible, `expected feasible for ${key}`).toBe("yes");
        }
    });

    it("rejects an unachievable out-degree vector", () => {
        const vectors = achievable();
        const impossible: Record<string, number> = {};
        for (const vertex of input.vertices) {
            impossible[vertex] = input.edges.length;
        }
        const key = input.vertices.map((vertex) => `${vertex}:${impossible[vertex]}`).join(",");
        expect(vectors.has(key)).toBe(false);
        const frame = orientationFrame(impossible);
        expect(frame.meta.feasible).toBe("no");
        expect(finalFrame(impossible).meta.feasible).toBe("no");
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates on a graph with no edges", () => {
        const list = [...hakimi.run({ vertices: ["A"], edges: [], outDegrees: { A: 0 } })];
        expect(list.length).toBeGreaterThan(0);
        const last = list[list.length - 1] as VisualFrame;
        expect(last.meta.feasible).toBe("yes");
    });
});
