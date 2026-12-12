/**
 * minimum-power-spanning-tree.test.ts – Exhaustive oracle and frame tests.
 */

import { describe, expect, it } from "vitest";
import minPower from "./minimum-power-spanning-tree";

type E3 = [string, string, number];

const VERTICES = ["A", "B", "C", "D", "E"];
const EDGES: E3[] = [
    ["A", "B", 4],
    ["A", "C", 2],
    ["B", "C", 1],
    ["B", "D", 5],
    ["C", "D", 2],
    ["D", "E", 3],
    ["C", "E", 8],
];

/** Independent exhaustive oracle: try every subset of V − 1 edges. */
function bruteForcePower(vertices: string[], edges: E3[]): number {
    const n = vertices.length;
    if (n <= 1) {
        return 0;
    }
    const index = new Map(vertices.map((label, i) => [label, i]));
    let best = Infinity;
    const total = 1 << edges.length;
    for (let mask = 0; mask < total; mask += 1) {
        if (popcount(mask) !== n - 1) {
            continue;
        }
        const parent = Array.from({ length: n }, (_, i) => i);
        const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
        const power = new Array<number>(n).fill(0);
        let ok = true;
        for (let e = 0; e < edges.length; e += 1) {
            if (!((mask >> e) & 1)) {
                continue;
            }
            const [a, b, w] = edges[e]!;
            const ia = index.get(a);
            const ib = index.get(b);
            if (ia === undefined || ib === undefined) {
                ok = false;
                break;
            }
            const ra = find(ia);
            const rb = find(ib);
            if (ra === rb) {
                ok = false;
                break;
            }
            parent[ra] = rb;
            power[ia] = Math.max(power[ia]!, w);
            power[ib] = Math.max(power[ib]!, w);
        }
        if (!ok) {
            continue;
        }
        const root = find(0);
        if (Array.from({ length: n }, (_, i) => find(i)).some((r) => r !== root)) {
            continue;
        }
        best = Math.min(best, power.reduce((sum, value) => sum + value, 0));
    }
    return Number.isFinite(best) ? best : -1;
}

function popcount(value: number): number {
    let count = 0;
    let v = value;
    while (v > 0) {
        count += v & 1;
        v >>= 1;
    }
    return count;
}

describe("Minimum Power Spanning Tree", () => {
    it("matches the exhaustive oracle on the default graph", () => {
        const frames = [...minPower.run(minPower.defaultInput)];
        const last = frames[frames.length - 1]!;
        expect(last.meta.bestPower).toBe(bruteForcePower(VERTICES, EDGES));
    });

    it("matches the exhaustive oracle on a second graph", () => {
        const vertices = ["P", "Q", "R", "S"];
        const edges: E3[] = [
            ["P", "Q", 1],
            ["Q", "R", 1],
            ["R", "S", 1],
            ["P", "S", 10],
            ["P", "R", 3],
        ];
        const frames = [...minPower.run({ vertices, edges })];
        expect(frames[frames.length - 1]!.meta.bestPower).toBe(bruteForcePower(vertices, edges));
    });

    it("reports the chosen edges as an actual spanning tree with that power", () => {
        const frames = [...minPower.run(minPower.defaultInput)];
        const last = frames[frames.length - 1]!;
        const chosen = String(last.meta.bestEdges)
            .split(",")
            .filter((part) => part.length > 0)
            .map(Number);
        expect(chosen).toHaveLength(VERTICES.length - 1);
        const parent = VERTICES.map((_, i) => i);
        const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
        const power = new Array<number>(VERTICES.length).fill(0);
        for (const index of chosen) {
            const [a, b, w] = EDGES[index]!;
            const ia = VERTICES.indexOf(a);
            const ib = VERTICES.indexOf(b);
            expect(find(ia)).not.toBe(find(ib));
            parent[find(ia)] = find(ib);
            power[ia] = Math.max(power[ia]!, w);
            power[ib] = Math.max(power[ib]!, w);
        }
        expect(new Set(VERTICES.map((_, i) => find(i))).size).toBe(1);
        expect(power.reduce((sum, value) => sum + value, 0)).toBe(last.meta.bestPower);
    });

    it("handles a single vertex", () => {
        const frames = [...minPower.run({ vertices: ["Z"], edges: [] })];
        expect(frames[frames.length - 1]!.meta.bestPower).toBe(0);
    });

    it("yields well-formed frames and terminates", () => {
        const generator = minPower.run(minPower.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(frames);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(minPower.pseudocode?.length ?? 0);
            for (const edge of frame.edges) {
                expect(frame.entities.some((e) => e.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((e) => e.id === edge.targetId)).toBe(true);
            }
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("is deterministic for the same input", () => {
        const first = [...minPower.run(minPower.defaultInput)];
        const second = [...minPower.run(minPower.defaultInput)];
        expect(second).toEqual(first);
    });
});
