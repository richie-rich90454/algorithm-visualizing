import { describe, expect, it } from "vitest";
import mod from "./paired-domination-exact";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    best?: number;
    bestSet?: string;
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

function adjacencyOf(edges: Array<[string, string]>): {
    labels: string[];
    adjacency: Map<string, string[]>;
} {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const adjacency = new Map<string, string[]>(labels.map((label) => [label, []]));
    for (const [a, b] of edges) {
        adjacency.get(a)!.push(b);
        adjacency.get(b)!.push(a);
    }
    return { labels, adjacency };
}

function hasPerfectMatching(vertices: string[], adjacency: Map<string, string[]>): boolean {
    const remaining = new Set(vertices);
    const search = (): boolean => {
        if (remaining.size === 0) return true;
        const first = [...remaining][0]!;
        remaining.delete(first);
        for (const neighbor of adjacency.get(first)!) {
            if (!remaining.has(neighbor)) continue;
            remaining.delete(neighbor);
            if (search()) return true;
            remaining.add(neighbor);
        }
        remaining.add(first);
        return false;
    };
    return search();
}

function oraclePairedDomination(edges: Array<[string, string]>): number {
    const { labels, adjacency } = adjacencyOf(edges);
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << labels.length; mask += 1) {
        const chosen = labels.filter((_, i) => (mask & (1 << i)) !== 0);
        const set = new Set(chosen);
        const dominating = labels.every(
            (label) =>
                set.has(label) || adjacency.get(label)!.some((neighbor) => set.has(neighbor)),
        );
        if (!dominating) continue;
        if (hasPerfectMatching(chosen, adjacency)) best = Math.min(best, chosen.length);
    }
    return best;
}

describe("Paired Domination (Exact)", () => {
    it("matches an independent exhaustive oracle", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.best).toBe(oraclePairedDomination(input.edges));
    });

    it("returns a dominating set with a perfect matching", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const chosen = meta.bestSet ? meta.bestSet.split(",") : [];
        expect(chosen.length).toBe(meta.best);
        const { labels, adjacency } = adjacencyOf(input.edges);
        const set = new Set(chosen);
        for (const label of labels) {
            if (set.has(label)) continue;
            expect(adjacency.get(label)!.some((neighbor) => set.has(neighbor))).toBe(true);
        }
        expect(hasPerfectMatching(chosen, adjacency)).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("caps subset enumeration on larger graphs", () => {
        const labels = Array.from({ length: 13 }, (_, i) => String.fromCharCode(65 + i));
        const edges: Array<[string, string]> = labels.map((label, i) => [
            label,
            labels[(i + 1) % labels.length] as string,
        ]);
        const frames = [...mod.run({ edges })];
        const meta = frames[frames.length - 1]!.meta as FrameMeta & { exhausted?: boolean };
        expect(meta.exhausted).toBe(true);
        expect(frames.length).toBeLessThan(20000);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
