/** lexicographic-max-flow.test.ts - exhaustive flow enumeration oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./lexicographic-max-flow";
import type { VisualFrame } from "@/types";

const framesOf = (input: unknown): VisualFrame[] => [...mod.run(input)];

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

const brute = (
    vertexCount: number,
    edges: Array<[number, number, number]>,
    source: number,
    sink: number,
): { value: number; flow: number[] } => {
    const m = edges.length;
    const caps = edges.map((edge) => edge[2]);
    const current = new Array<number>(m).fill(0);
    let bestValue = -1;
    let bestFlow: number[] = new Array<number>(m).fill(0);
    const visit = (i: number): void => {
        if (i === m) {
            const net = new Array<number>(vertexCount).fill(0);
            edges.forEach(([u, v], e) => {
                net[u] = (net[u] as number) - (current[e] as number);
                net[v] = (net[v] as number) + (current[e] as number);
            });
            for (let v = 0; v < vertexCount; v += 1) {
                if (v !== source && v !== sink && (net[v] as number) !== 0) return;
            }
            if ((net[source] as number) !== -(net[sink] as number)) return;
            const value = net[sink] as number;
            if (value < 0) return;
            if (value > bestValue) {
                bestValue = value;
                bestFlow = [...current];
            } else if (value === bestValue) {
                for (let e = 0; e < m; e += 1) {
                    if ((current[e] as number) !== (bestFlow[e] as number)) {
                        if ((current[e] as number) > (bestFlow[e] as number)) bestFlow = [...current];
                        break;
                    }
                }
            }
            return;
        }
        for (let x = 0; x <= (caps[i] as number); x += 1) {
            current[i] = x;
            visit(i + 1);
        }
    };
    visit(0);
    return { value: bestValue, flow: bestFlow };
};

describe("Lexicographic Maximum Flow", () => {
    it("matches exhaustive enumeration on the default input", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: Array<[string, string, number]>; source: string; sink: string };
        const frames = framesOf(input);
        checkFrames(frames, true);
        const index = new Map(input.vertices.map((v, i) => [v, i]));
        const numeric = input.edges.map(([u, v, c]) => [index.get(u) as number, index.get(v) as number, c] as [number, number, number]);
        const expected = brute(input.vertices.length, numeric, index.get(input.source) as number, index.get(input.sink) as number);
        const last = frames[frames.length - 1];
        expect(last?.meta["value"]).toBe(expected.value);
        expect(last?.meta["flow"]).toEqual(expected.flow);
    });

    it("matches exhaustive enumeration on random small networks", () => {
        let seed = 112358;
        const rand = (): number => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 10; trial += 1) {
            const vertices = ["S", "A", "B", "T"];
            const index = new Map(vertices.map((v, i) => [v, i]));
            const edges: Array<[string, string, number]> = [];
            for (const [u, v] of [
                ["S", "A"],
                ["S", "B"],
                ["A", "B"],
                ["A", "T"],
                ["B", "T"],
            ]) {
                if (rand() < 0.85) edges.push([u as string, v as string, 1 + Math.floor(rand() * 2)]);
            }
            if (edges.length === 0) continue;
            const frames = framesOf({ vertices, edges, source: "S", sink: "T" });
            checkFrames(frames);
            const numeric = edges.map(([u, v, c]) => [index.get(u) as number, index.get(v) as number, c] as [number, number, number]);
            const expected = brute(vertices.length, numeric, index.get("S") as number, index.get("T") as number);
            const last = frames[frames.length - 1];
            expect(last?.meta["value"]).toBe(expected.value);
            expect(last?.meta["flow"]).toEqual(expected.flow);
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
