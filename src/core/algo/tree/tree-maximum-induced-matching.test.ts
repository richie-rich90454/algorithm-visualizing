/** Brute-force induced-matching check, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./tree-maximum-induced-matching";
import type { VisualFrame } from "@/types";

type Parents = Record<string, string | null>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function adjacencyOf(parentMap: Parents, ids: string[]): Map<string, Set<string>> {
    const adjacency = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
    for (const id of ids) {
        const parent = parentMap[id] ?? null;
        if (parent !== null && adjacency.has(parent)) {
            adjacency.get(id)?.add(parent);
            adjacency.get(parent)?.add(id);
        }
    }
    return adjacency;
}

function bruteForce(parentMap: Parents, ids: string[]): number {
    const adjacency = adjacencyOf(parentMap, ids);
    const edges: Array<[string, string]> = [];
    for (const id of ids) {
        const parent = parentMap[id] ?? null;
        if (parent !== null) edges.push([parent, id]);
    }
    let best = 0;
    const total = 1 << edges.length;
    for (let mask = 0; mask < total; mask += 1) {
        const picked: Array<[string, string]> = [];
        for (let i = 0; i < edges.length; i += 1)
            if ((mask & (1 << i)) !== 0) picked.push(edges[i] as [string, string]);
        let valid = true;
        for (let i = 0; i < picked.length && valid; i += 1) {
            for (let j = i + 1; j < picked.length && valid; j += 1) {
                const first = picked[i] as [string, string];
                const second = picked[j] as [string, string];
                for (const u of first) {
                    for (const v of second) {
                        if (u === v || adjacency.get(u)?.has(v)) valid = false;
                    }
                }
            }
        }
        if (valid) best = Math.max(best, picked.length);
    }
    return best;
}

const CASES: Array<{ parentMap: Parents; ids: string[] }> = [
    {
        parentMap: { A: null, B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G"],
    },
    {
        parentMap: { A: null, B: "A", C: "B", D: "C", E: "D", F: "E" },
        ids: ["A", "B", "C", "D", "E", "F"],
    },
    { parentMap: { A: null, B: "A", C: "A", D: "A", E: "A" }, ids: ["A", "B", "C", "D", "E"] },
    {
        parentMap: { A: null, B: "A", C: "B", D: "B", E: "C", F: "C", G: "D", H: "D" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    // v has a leaf child and a child whose own child can be matched: the two
    // candidate edges are adjacent, so only one may be chosen.
    { parentMap: { c: "v", o: "v", g: "o" }, ids: ["v", "c", "o", "g"] },
];

describe("Tree Maximum Induced Matching", () => {
    it("matches brute force over every edge subset", () => {
        for (const testCase of CASES) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["matching"]).toBe(
                bruteForce(testCase.parentMap, testCase.ids),
            );
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
