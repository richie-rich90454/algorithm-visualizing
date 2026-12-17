/**
 * hull-number.test.ts - Independent P3-closure oracle, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hull-number";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function oracleHullNumber(adjacency: Adjacency): number {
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
    for (let size = 1; size <= n; size += 1) {
        for (let mask = 0; mask < 1 << n; mask += 1) {
            let bits = 0;
            for (let v = 0; v < n; v += 1) if ((mask >> v) & 1) bits += 1;
            if (bits !== size) continue;
            const hull = new Set<number>();
            for (let v = 0; v < n; v += 1) if ((mask >> v) & 1) hull.add(v);
            let changed = true;
            while (changed) {
                changed = false;
                for (let v = 0; v < n; v += 1) {
                    if (hull.has(v)) continue;
                    let count = 0;
                    for (const u of neighbors[v] ?? []) if (hull.has(u)) count += 1;
                    if (count >= 2) {
                        hull.add(v);
                        changed = true;
                    }
                }
            }
            if (hull.size === n) return size;
        }
    }
    return n;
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

describe("Hull Number (P3-Convexity)", () => {
    it("matches an independent closure oracle", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { graph: Adjacency }).graph,
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B"], B: ["A", "C", "D", "E"], C: ["B"], D: ["B"], E: ["B"] },
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B"], B: ["A", "C"], C: ["B"] },
            { A: [], B: [], C: [] },
            { A: [] },
            { A: ["B"], B: ["A"], C: ["D"], D: ["C"] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            expect(Number(frames.at(-1)?.meta["hullNumber"])).toBe(oracleHullNumber(graph));
        }
    });

    it("needs every leaf on a path", () => {
        const path = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] };
        expect(oracleHullNumber(path)).toBe(3);
        const frames = collect({ graph: path });
        expect(Number(frames.at(-1)?.meta["hullNumber"])).toBe(3);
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
