/**
 * edge-connectivity-augmentation.test.ts – Naive bridge oracle and structural checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./edge-connectivity-augmentation";

type Frames = ReturnType<typeof framesOf>;

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function checkFrameShape(frames: Frames) {
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe(mod.visualType);
        referenced.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
}

const keyOf = (u: string, v: string) => [u, v].sort().join("|");

function baseGraph(): { labels: string[]; edges: Array<[string, string]> } {
    const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            const key = keyOf(u, v);
            if (!seen.has(key)) {
                seen.add(key);
                edges.push([u, v]);
            }
        }
    }
    return { labels, edges };
}

/** An edge is a bridge when deleting it disconnects the graph. */
function naiveBridges(labels: string[], edges: Array<[string, string]>): Set<string> {
    const bridges = new Set<string>();
    const adjacency = new Map<string, Array<[string, string]>>(labels.map((label) => [label, []]));
    for (const [u, v] of edges) {
        adjacency.get(u)?.push([v, keyOf(u, v)]);
        adjacency.get(v)?.push([u, keyOf(u, v)]);
    }
    for (const [u, v] of edges) {
        const skip = keyOf(u, v);
        const seen = new Set<string>([u]);
        const queue = [u];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const [next, edgeKey] of adjacency.get(current) ?? []) {
                if (edgeKey === skip || seen.has(next)) continue;
                seen.add(next);
                queue.push(next);
            }
        }
        if (!seen.has(v)) bridges.add(skip);
    }
    return bridges;
}

function leafCount(labels: string[], edges: Array<[string, string]>, bridges: Set<string>): number {
    const adjacency = new Map<string, string[]>(labels.map((label) => [label, []]));
    for (const [u, v] of edges) {
        adjacency.get(u)?.push(v);
        adjacency.get(v)?.push(u);
    }
    const component = new Map<string, number>();
    let count = 0;
    for (const label of labels) {
        if (component.has(label)) continue;
        const queue = [label];
        component.set(label, count);
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adjacency.get(u) ?? []) {
                if (bridges.has(keyOf(u, v)) || component.has(v)) continue;
                component.set(v, count);
                queue.push(v);
            }
        }
        count += 1;
    }
    const degree = new Map<number, number>();
    for (const bridge of bridges) {
        const [u, v] = bridge.split("|") as [string, string];
        const cu = component.get(u) as number;
        const cv = component.get(v) as number;
        degree.set(cu, (degree.get(cu) ?? 0) + 1);
        degree.set(cv, (degree.get(cv) ?? 0) + 1);
    }
    let leaves = 0;
    for (const value of degree.values()) if (value === 1) leaves += 1;
    return leaves;
}

describe("Edge-Connectivity Augmentation", () => {
    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        checkFrameShape(frames);
    });

    it("is deterministic", () => {
        const a = framesOf(mod.defaultInput).at(-1);
        const b = framesOf(mod.defaultInput).at(-1);
        expect(a?.meta.addedEdges).toBe(b?.meta.addedEdges);
    });

    it("reports exactly the naive bridges", () => {
        const { labels, edges } = baseGraph();
        const expected = [...naiveBridges(labels, edges)].sort();
        const frame = framesOf(mod.defaultInput).find((f) => f.meta.bridges !== undefined);
        const reported = String(frame?.meta.bridges)
            .split(",")
            .filter(Boolean)
            .sort();
        expect(reported).toEqual(expected);
    });

    it("adds the minimum number of edges and removes every bridge", () => {
        const { labels, edges } = baseGraph();
        const bridges = naiveBridges(labels, edges);
        const leaves = leafCount(labels, edges, bridges);
        const expected = leaves <= 1 ? 0 : Math.ceil(leaves / 2);

        const final = framesOf(mod.defaultInput).at(-1);
        const added = String(final?.meta.addedEdges)
            .split(",")
            .filter(Boolean)
            .map((entry) => entry.split("-") as [string, string]);
        expect(added.length).toBe(expected);

        const augmented = [...edges, ...added];
        expect(naiveBridges(labels, augmented).size).toBe(0);

        const seen = new Set<string>([labels[0] as string]);
        const queue = [labels[0] as string];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const [a, b] of augmented) {
                if (a === u && !seen.has(b)) {
                    seen.add(b);
                    queue.push(b);
                } else if (b === u && !seen.has(a)) {
                    seen.add(a);
                    queue.push(a);
                }
            }
        }
        expect(seen.size).toBe(labels.length);
    });
});
