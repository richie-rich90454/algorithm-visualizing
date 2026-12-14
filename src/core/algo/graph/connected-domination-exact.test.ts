import { describe, expect, it } from "vitest";
import mod from "./connected-domination-exact";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    best?: number;
    bestSet?: string;
    bestMask?: number;
}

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

function oracleConnectedDomination(edges: Array<[string, string]>): number {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    for (const [a, b] of edges) {
        const i = index.get(a)!;
        const j = index.get(b)!;
        adjacency[i]!.push(j);
        adjacency[j]!.push(i);
    }
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const members: number[] = [];
        for (let v = 0; v < n; v += 1) if ((mask & (1 << v)) !== 0) members.push(v);
        const inSet = new Set(members);
        let dominating = true;
        for (let v = 0; v < n; v += 1) {
            if (inSet.has(v)) continue;
            if (!adjacency[v]!.some((w) => inSet.has(w))) {
                dominating = false;
                break;
            }
        }
        if (!dominating || members.length === 0) continue;
        const reached = new Set<number>([members[0]!]);
        const queue = [members[0]!];
        while (queue.length > 0) {
            const v = queue.pop()!;
            for (const w of adjacency[v]!) {
                if (inSet.has(w) && !reached.has(w)) {
                    reached.add(w);
                    queue.push(w);
                }
            }
        }
        if (reached.size === members.length) best = Math.min(best, members.length);
    }
    return best;
}

describe("Connected Domination (Exact)", () => {
    it("matches an independent exhaustive oracle", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.best).toBe(oracleConnectedDomination(input.edges));
    });

    it("returns a dominating set whose induced subgraph is connected", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const chosen = new Set(meta.bestSet ? meta.bestSet.split(",") : []);
        expect(chosen.size).toBe(meta.best);
        const labels = [...new Set(input.edges.flatMap(([a, b]) => [a, b]))].sort();
        for (const label of labels) {
            if (chosen.has(label)) continue;
            const adjacent = input.edges.some(
                ([a, b]) => (a === label && chosen.has(b)) || (b === label && chosen.has(a)),
            );
            expect(adjacent).toBe(true);
        }
        const first = [...chosen][0]!;
        const reached = new Set([first]);
        const queue = [first];
        while (queue.length > 0) {
            const v = queue.pop()!;
            for (const [a, b] of input.edges) {
                const w = a === v ? b : b === v ? a : null;
                if (w && chosen.has(w) && !reached.has(w)) {
                    reached.add(w);
                    queue.push(w);
                }
            }
        }
        expect(reached.size).toBe(chosen.size);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
