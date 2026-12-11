import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./chordal-bipartite-recognition";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent oracle: search every vertex subset for an induced cycle of length >= 6. */
function isChordalBipartite(graph: Adj): boolean {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adj = Array.from({ length: n }, () => new Set<number>());
    for (const [from, targets] of Object.entries(graph)) {
        for (const to of targets) {
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            if (i !== j) {
                adj[i]!.add(j);
                adj[j]!.add(i);
            }
        }
    }
    const color = new Array<number>(n).fill(-1);
    for (let s = 0; s < n; s += 1) {
        if (color[s] !== -1) continue;
        color[s] = 0;
        const queue = [s];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            for (const v of adj[u]!) {
                if (color[v] === -1) {
                    color[v] = 1 - color[u]!;
                    queue.push(v);
                } else if (color[v] === color[u]) {
                    return false;
                }
            }
        }
    }
    for (let mask = 1; mask < 1 << n; mask += 1) {
        const subset: number[] = [];
        for (let i = 0; i < n; i += 1) {
            if (mask & (1 << i)) subset.push(i);
        }
        if (subset.length < 6) continue;
        const member = new Set(subset);
        let allDegreeTwo = true;
        for (const v of subset) {
            let degree = 0;
            for (const w of adj[v]!) {
                if (member.has(w)) degree += 1;
            }
            if (degree !== 2) {
                allDegreeTwo = false;
                break;
            }
        }
        if (!allDegreeTwo) continue;
        const seen = new Set<number>([subset[0]!]);
        const queue = [subset[0]!];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            for (const w of adj[u]!) {
                if (member.has(w) && !seen.has(w)) {
                    seen.add(w);
                    queue.push(w);
                }
            }
        }
        if (seen.size === subset.length) {
            return false;
        }
    }
    return true;
}

describe("Chordal Bipartite Recognition", () => {
    it("agrees with the brute-force induced-cycle oracle on the default graph", () => {
        const input = mod.defaultInput as { graph: Adj };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = isChordalBipartite(input.graph);
        const last = frames[frames.length - 1]!;
        expect(last.meta["chordalBipartite"]).toBe(expected);
        expect(last.meta["bipartite"]).toBe(true);
        if (expected) {
            expect(last.meta["remainingEdges"]).toBe(0);
        } else {
            expect(last.meta["remainingEdges"]).toBeGreaterThan(0);
        }
    });

    it("matches the oracle on complete bipartite graphs, cycles, and trees", () => {
        const cases: Adj[] = [
            { A: ["X", "Y", "Z"], B: ["X", "Y", "Z"], C: ["X", "Y", "Z"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "F"], F: ["E", "A"] },
            { A: ["B"], B: ["A", "C", "D"], C: ["B"], D: ["B", "E"], E: ["D"] },
            { A: ["B", "C"], B: ["A", "D"], C: ["A", "D"], D: ["B", "C", "E"], E: ["D"] },
        ];
        for (const graph of cases) {
            const frames = [...mod.run({ graph })];
            checkFrames(frames);
            const expected = isChordalBipartite(graph);
            expect(frames[frames.length - 1]!.meta["chordalBipartite"]).toBe(expected);
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(a.length);
        expect(generator.next().done).toBe(true);
    });
});
