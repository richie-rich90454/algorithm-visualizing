/**
 * minimum-unicyclic-spanning-subgraph.test.ts - Checks against subset enumeration.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import unicyclic from "./minimum-unicyclic-spanning-subgraph";

interface UnicyclicInput {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

const INPUT = unicyclic.defaultInput as UnicyclicInput;

/** Cheapest connected edge subset with exactly |V| edges (one cycle). */
function oracle(): number {
    const { vertices, edges } = INPUT;
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));
    let best = Infinity;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const picked: number[] = [];
        for (let i = 0; i < edges.length; i += 1) if (mask & (1 << i)) picked.push(i);
        if (picked.length !== n) continue;
        const parent = vertices.map((_, i) => i);
        const find = (x: number): number => (parent[x] === x ? x : find(parent[x] as number));
        let weight = 0;
        let ok = true;
        for (const i of picked) {
            const [u, v, w] = edges[i] ?? [];
            const a = index.get(u as string);
            const b = index.get(v as string);
            if (a === undefined || b === undefined) {
                ok = false;
                break;
            }
            parent[find(b)] = find(a);
            weight += w ?? 0;
        }
        if (!ok) continue;
        const roots = new Set(vertices.map((_, i) => find(i)));
        if (roots.size === 1) best = Math.min(best, weight);
    }
    return best;
}

function allFrames(): VisualFrame[] {
    return [...unicyclic.run(unicyclic.defaultInput)];
}

describe("Minimum Unicyclic Spanning Subgraph", () => {
    it("matches the exhaustive oracle", () => {
        const frames = allFrames();
        const last = frames[frames.length - 1]!;
        expect(last.meta["bestWeight"]).toBe(oracle());
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = allFrames();
        const lineCount = (unicyclic.pseudocode ?? []).length;
        const seen = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            seen.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(seen.has(line)).toBe(true);
    });

    it("terminates with a finite number of frames", () => {
        let count = 0;
        for (const _ of unicyclic.run(unicyclic.defaultInput)) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(1000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(allFrames())).toBe(JSON.stringify(allFrames()));
    });
});
