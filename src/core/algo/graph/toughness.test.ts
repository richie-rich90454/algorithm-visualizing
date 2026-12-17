/**
 * toughness.test.ts - Independent exhaustive-cut oracle, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./toughness";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function oracleToughness(adjacency: Adjacency): string {
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const neighbors: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to || !index.has(from) || !index.has(to)) continue;
            neighbors[index.get(from) as number]?.add(index.get(to) as number);
            neighbors[index.get(to) as number]?.add(index.get(from) as number);
        }
    }
    let bestNum = 0;
    let bestDen = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let removed = 0;
        for (let v = 0; v < n; v += 1) if ((mask >> v) & 1) removed += 1;
        const seen = new Array<boolean>(n).fill(false);
        for (let v = 0; v < n; v += 1) if ((mask >> v) & 1) seen[v] = true;
        let components = 0;
        for (let start = 0; start < n; start += 1) {
            if (seen[start]) continue;
            components += 1;
            const stack = [start];
            seen[start] = true;
            while (stack.length > 0) {
                const current = stack.pop() as number;
                for (const next of neighbors[current] ?? []) {
                    if (seen[next]) continue;
                    seen[next] = true;
                    stack.push(next);
                }
            }
        }
        if (components < 2) continue;
        if (bestDen === 0 || removed * bestDen < bestNum * components) {
            bestNum = removed;
            bestDen = components;
        }
    }
    if (bestDen === 0) return "infinite";
    const gcd = (a: number, b: number): number => (b === 0 ? Math.max(1, a) : gcd(b, a % b));
    const divisor = gcd(bestNum, bestDen);
    return `${bestNum / divisor}/${bestDen / divisor}`;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Vertex Toughness", () => {
    it("matches an independent exhaustive-cut oracle", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { graph: Adjacency }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B"], D: ["A", "B"] },
            { A: [], B: [] },
            { A: [] },
            { A: ["B"], B: ["A"], C: ["D"], D: ["C"] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            expect(String(frames.at(-1)?.meta["toughness"])).toBe(oracleToughness(graph));
        }
    });

    it("reports known values", () => {
        const path = collect({
            graph: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] },
        });
        expect(String(path.at(-1)?.meta["toughness"])).toBe("1/2");
        const complete = collect({ graph: { A: ["B"], B: ["A"] } });
        expect(String(complete.at(-1)?.meta["toughness"])).toBe("infinite");
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
