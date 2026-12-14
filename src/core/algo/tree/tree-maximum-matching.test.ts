/**
 * tree-maximum-matching.test.ts - checks the tree matching DP against brute force.
 */

import { describe, expect, it } from "vitest";
import module from "./tree-maximum-matching";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; state: string }>;
    edges: Array<{ id: string; sourceId: string; targetId: string; state: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const PARENT: Record<string, string | null> = { A: null, B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" };
const IDS = Object.keys(PARENT);
const EDGES: Array<[string, string]> = IDS.filter((id) => PARENT[id]).map((id) => [PARENT[id] as string, id]);

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

/** Independent oracle: try every subset of edges and keep the largest valid matching. */
function bruteForceMatching(): number {
    let best = 0;
    for (let mask = 0; mask < 1 << EDGES.length; mask += 1) {
        const used = new Set<string>();
        let size = 0;
        let valid = true;
        for (let bit = 0; bit < EDGES.length && valid; bit += 1) {
            if ((mask & (1 << bit)) === 0) continue;
            const [u, v] = EDGES[bit] as [string, string];
            if (used.has(u) || used.has(v)) {
                valid = false;
            } else {
                used.add(u);
                used.add(v);
                size += 1;
            }
        }
        if (valid && size > best) best = size;
    }
    return best;
}

describe("TreeMaximumMatching", () => {
    it("matches the brute-force oracle", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.matchingSize).toBe(bruteForceMatching());
    });

    it("reports only valid matching edges", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const chosen = last.meta.matchingEdges as string[];
        const key = new Set(EDGES.map(([u, v]) => `${u}-${v}`));
        const used = new Set<string>();
        for (const edge of chosen) {
            expect(key.has(edge)).toBe(true);
            const [u, v] = edge.split("-") as [string, string];
            expect(used.has(u)).toBe(false);
            expect(used.has(v)).toBe(false);
            used.add(u);
            used.add(v);
        }
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (module.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
