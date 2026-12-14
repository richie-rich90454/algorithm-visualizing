/**
 * conflict-constrained-mst.test.ts - Checks against exhaustive enumeration.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import conflictMst from "./conflict-constrained-mst";

interface ConflictInput {
    vertices: string[];
    edges: Array<[string, string, number]>;
    conflicts: Array<[number, number]>;
}

const INPUT = conflictMst.defaultInput as ConflictInput;

/** Minimum conflict-free spanning tree by trying every edge subset. */
function oracle(): number {
    const { vertices, edges, conflicts } = INPUT;
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const conflictSet = new Set(conflicts.map(([a, b]) => `${Math.min(a, b)}|${Math.max(a, b)}`));
    let best = Infinity;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const picked: number[] = [];
        for (let i = 0; i < edges.length; i += 1) if (mask & (1 << i)) picked.push(i);
        if (picked.length !== n - 1) continue;
        let clash = false;
        for (const [a, b] of conflicts) {
            if (picked.includes(a) && picked.includes(b)) clash = true;
        }
        if (clash) continue;
        const parent = vertices.map((_, i) => i);
        const find = (x: number): number => (parent[x] === x ? x : find(parent[x] as number));
        let weight = 0;
        let acyclic = true;
        for (const i of picked) {
            const [u, v, w] = edges[i] ?? [];
            const a = index.get(u as string);
            const b = index.get(v as string);
            if (a === undefined || b === undefined) {
                acyclic = false;
                break;
            }
            const ra = find(a);
            const rb = find(b);
            if (ra === rb) {
                acyclic = false;
                break;
            }
            parent[rb] = ra;
            weight += w ?? 0;
        }
        if (acyclic) best = Math.min(best, weight);
    }
    return best;
}

function allFrames(): VisualFrame[] {
    return [...conflictMst.run(conflictMst.defaultInput)];
}

describe("MST with Conflict Pairs", () => {
    it("matches the exhaustive oracle", () => {
        const frames = allFrames();
        const last = frames[frames.length - 1]!;
        expect(last.meta["bestWeight"]).toBe(oracle());
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = allFrames();
        const lineCount = (conflictMst.pseudocode ?? []).length;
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
        for (const _ of conflictMst.run(conflictMst.defaultInput)) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(5000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(allFrames())).toBe(JSON.stringify(allFrames()));
    });
});
