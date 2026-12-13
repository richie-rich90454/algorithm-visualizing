/**
 * thue-coloring.test.ts - Independent square-free verifier and exhaustive
 * minimal-color oracle, frame shape, pseudocode coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./thue-coloring";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function buildSets(adjacency: Adj): Map<string, string[]> {
    const sets = new Map<string, Set<string>>();
    for (const v of verticesOf(adjacency)) sets.set(v, new Set());
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            sets.get(u)?.add(v);
            sets.get(v)?.add(u);
        }
    }
    return new Map([...sets].map(([v, set]) => [v, [...set].sort()]));
}

/** Enumerate every simple path and reject any even one whose halves agree. */
function isNonrepetitive(adjacency: Adj, color: Map<string, number>): boolean {
    const sets = buildSets(adjacency);
    const path: string[] = [];
    const used = new Set<string>();
    const halvesAgree = (): boolean => {
        const half = path.length / 2;
        for (let i = 0; i < half; i += 1) {
            if (color.get(path[i] as string) !== color.get(path[half + i] as string)) return false;
        }
        return true;
    };
    const visit = (v: string): boolean => {
        path.push(v);
        used.add(v);
        if (path.length % 2 === 0 && halvesAgree()) {
            path.pop();
            used.delete(v);
            return false;
        }
        for (const next of sets.get(v) ?? []) {
            if (used.has(next)) continue;
            if (!visit(next)) {
                path.pop();
                used.delete(v);
                return false;
            }
        }
        path.pop();
        used.delete(v);
        return true;
    };
    for (const start of [...sets.keys()].sort()) {
        if (!visit(start)) return false;
    }
    return true;
}

/** Exhaustive search for the least k admitting a nonrepetitive coloring. */
function minimalColors(adjacency: Adj): number {
    const vertices = verticesOf(adjacency);
    const n = vertices.length;
    for (let k = 1; k <= n; k += 1) {
        const assignment = new Array<number>(n).fill(0);
        const total = k ** n;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            for (let i = 0; i < n; i += 1) {
                assignment[i] = rest % k;
                rest = Math.floor(rest / k);
            }
            const color = new Map(vertices.map((v, i) => [v, assignment[i] as number]));
            if (isNonrepetitive(adjacency, color)) return k;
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

describe("Thue Coloring", () => {
    it("produces a square-free coloring with the fewest colors", () => {
        const cases: Adj[] = [
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "F"], F: ["E"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B"], B: ["A", "C", "D"], C: ["B"], D: ["B", "E"], E: ["D"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
        ];
        for (const graph of cases) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            const order = last.entities.map((entity) => entity.label).sort();
            const values = last.meta["colors"] as number[];
            const color = new Map(order.map((v, i) => [v, values[i] as number]));
            expect(isNonrepetitive(graph, color)).toBe(true);
            expect(last.meta["colorsNeeded"]).toBe(minimalColors(graph));
        }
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
