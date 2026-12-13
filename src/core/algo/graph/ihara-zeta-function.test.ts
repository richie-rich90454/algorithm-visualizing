/**
 * ihara-zeta-function.test.ts - Independent triangle and 4-cycle counts,
 * prime-cycle structural validation, frame shape, pseudocode coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ihara-zeta-function";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function neighborSets(adjacency: Adj): Map<string, Set<string>> {
    const sets = new Map(verticesOf(adjacency).map((v) => [v, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            sets.get(u)?.add(v);
            sets.get(v)?.add(u);
        }
    }
    return sets;
}

function countTriangles(adjacency: Adj): number {
    const sets = neighborSets(adjacency);
    const vertices = [...sets.keys()];
    let count = 0;
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            for (let k = j + 1; k < vertices.length; k += 1) {
                const a = vertices[i] as string;
                const b = vertices[j] as string;
                const c = vertices[k] as string;
                if (sets.get(a)?.has(b) && sets.get(b)?.has(c) && sets.get(a)?.has(c)) count += 1;
            }
        }
    }
    return count;
}

/** Sum over vertex pairs of C(common neighbors, 2), halved. */
function countFourCycles(adjacency: Adj): number {
    const sets = neighborSets(adjacency);
    const vertices = [...sets.keys()].sort();
    let total = 0;
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            const a = vertices[i] as string;
            const b = vertices[j] as string;
            let common = 0;
            for (const w of sets.get(a) ?? []) if (sets.get(b)?.has(w)) common += 1;
            total += (common * (common - 1)) / 2;
        }
    }
    return total / 2;
}

function canonical(ids: string[]): string {
    const rotations = ids.map((_, r) => [...ids.slice(r), ...ids.slice(0, r)].join("|"));
    return rotations.sort()[0] as string;
}

function period(ids: string[]): number {
    for (let p = 1; p < ids.length; p += 1) {
        if (ids.length % p !== 0) continue;
        let ok = true;
        for (let i = p; i < ids.length; i += 1) {
            if (ids[i] !== ids[i - p]) {
                ok = false;
                break;
            }
        }
        if (ok) return p;
    }
    return ids.length;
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

function primeCounts(frames: VisualFrame[]): number[] {
    return (frames.at(-1) as VisualFrame).meta["primeCounts"] as number[];
}

describe("Ihara Zeta Function", () => {
    it("counts two prime cycles per triangle and per 4-cycle", () => {
        const graphs: Adj[] = [
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph, maxLength: 6 });
            checkFrames(frames);
            const counts = primeCounts(frames);
            expect(counts[3]).toBe(2 * countTriangles(graph));
            expect(counts[4]).toBe(2 * countFourCycles(graph));
        }
    });

    it("reports no prime cycles on a tree and two on a 5-cycle", () => {
        const tree: Adj = { A: ["B", "C"], B: ["A", "D"], C: ["A"], D: ["B"] };
        expect(primeCounts(collect({ graph: tree, maxLength: 6 }))).toEqual([0, 0, 0, 0, 0, 0, 0]);
        const cycle: Adj = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] };
        expect(primeCounts(collect({ graph: cycle, maxLength: 6 }))[5]).toBe(2);
    });

    it("lists only closed, non-backtracking, primitive, canonical cycles", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const cycles = (frames.at(-1) as VisualFrame).meta["primeCycles"] as string[];
        expect(cycles.length).toBeGreaterThan(0);
        for (const cycle of cycles) {
            const ids = cycle.split("|");
            const arcs = ids.map((id) => id.split("->") as [string, string]);
            for (let i = 0; i < arcs.length; i += 1) {
                const current = arcs[i] as [string, string];
                const following = arcs[(i + 1) % arcs.length] as [string, string];
                expect(current[1]).toBe(following[0]);
                expect(current[0]).not.toBe(following[1]);
            }
            expect(period(ids)).toBe(ids.length);
            expect(canonical(ids)).toBe(cycle);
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
