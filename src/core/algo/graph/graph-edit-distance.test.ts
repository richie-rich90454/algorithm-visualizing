/**
 * graph-edit-distance.test.ts – Exact cost compared with an independent
 * mapping enumerator on small graphs, plus frame shape, termination, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./graph-edit-distance";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

function toMatrix(graph: Record<string, string[]>): {
    vertices: string[];
    adj: boolean[][];
} {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(vertices.map((v, i) => [v, i]));
    const adj = vertices.map(() => vertices.map(() => false));
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            const i = index.get(u) as number;
            const j = index.get(v) as number;
            if (i !== j) {
                adj[i]![j] = true;
                adj[j]![i] = true;
            }
        }
    }
    return { vertices, adj };
}

/** Independent oracle: enumerate every injective partial mapping recursively. */
function referenceDistance(
    source: Record<string, string[]>,
    target: Record<string, string[]>,
): number {
    const s = toMatrix(source);
    const t = toMatrix(target);
    const n1 = s.vertices.length;
    const n2 = t.vertices.length;
    const map = new Array<number>(n1).fill(-1);
    const used = new Array<boolean>(n2).fill(false);
    let best = n1 + n2 + 100;

    const score = (): number => {
        let matched = 0;
        for (const v of map) if (v >= 0) matched += 1;
        let cost = n1 + n2 - 2 * matched;
        for (let i = 0; i < n1; i += 1) {
            for (let j = i + 1; j < n1; j += 1) {
                if (!s.adj[i]?.[j]) continue;
                const ti = map[i] as number;
                const tj = map[j] as number;
                if (ti >= 0 && tj >= 0 && t.adj[ti]?.[tj]) continue;
                cost += 1;
            }
        }
        for (let i = 0; i < n2; i += 1) {
            for (let j = i + 1; j < n2; j += 1) {
                if (!t.adj[i]?.[j]) continue;
                const si = map.indexOf(i);
                const sj = map.indexOf(j);
                if (si >= 0 && sj >= 0 && s.adj[si]?.[sj]) continue;
                cost += 1;
            }
        }
        return cost;
    };

    const visit = (index: number): void => {
        if (index === n1) {
            best = Math.min(best, score());
            return;
        }
        map[index] = -1;
        visit(index + 1);
        for (let v = 0; v < n2; v += 1) {
            if (used[v]) continue;
            used[v] = true;
            map[index] = v;
            visit(index + 1);
            map[index] = -1;
            used[v] = false;
        }
    };
    visit(0);
    return best;
}

describe("Graph Edit Distance", () => {
    it("matches an independent mapping enumerator on small graphs", () => {
        const cases: Array<{ source: Record<string, string[]>; target: Record<string, string[]> }> =
            [
                {
                    source: { A: ["B"], B: ["A", "C"], C: ["B"] },
                    target: { X: ["Y", "Z"], Y: ["X", "Z"], Z: ["X", "Y"] },
                },
                {
                    source: { A: ["B", "C"], B: ["A"], C: ["A"] },
                    target: { X: ["Y"], Y: ["X"] },
                },
                {
                    source: { A: ["B"], B: ["A"] },
                    target: { X: ["Y", "Z"], Y: ["X"], Z: ["X"] },
                },
                {
                    source: { A: [], B: [], C: ["A"] },
                    target: { X: ["Y"], Y: ["X"], Z: [] },
                },
            ];
        for (const { source, target } of cases) {
            const frames = collect({ source, target });
            checkFrames(frames);
            const final = frames[frames.length - 1];
            expect(final?.meta.bestCost).toBe(referenceDistance(source, target));
        }
    });

    it("keeps the reported best mapping injective", () => {
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1];
        const mapping = final?.meta.bestMapping as string[];
        const targets = mapping.map((entry) => entry.split("->")[1]);
        expect(new Set(targets).size).toBe(targets.length);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(20000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
