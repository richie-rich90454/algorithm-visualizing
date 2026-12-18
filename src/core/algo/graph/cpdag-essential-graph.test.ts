import { describe, expect, it } from "vitest";
import mod from "./cpdag-essential-graph";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    cpdag?: string[];
    directed?: number;
    undirected?: number;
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

function vStructures(pairs: Array<[string, string]>, skeleton: Set<string>): Set<string> {
    const parents = new Map<string, string[]>();
    for (const [a, b] of pairs) {
        const list = parents.get(b) ?? [];
        if (!list.includes(a)) list.push(a);
        parents.set(b, list);
    }
    const result = new Set<string>();
    for (const [b, ps] of parents) {
        for (let i = 0; i < ps.length; i += 1) {
            for (let j = i + 1; j < ps.length; j += 1) {
                const a = ps[i]!;
                const c = ps[j]!;
                const key = [a, c].sort().join("|");
                if (!skeleton.has(key)) result.add(`${key}>${b}`);
            }
        }
    }
    return result;
}

function oracleCpdag(pairs: Array<[string, string]>): Map<string, string> {
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    const skeletonPairs = [
        ...new Map(
            pairs.map(([a, b]) => {
                const sorted: [string, string] = a < b ? [a, b] : [b, a];
                return [`${sorted[0]}|${sorted[1]}`, sorted];
            }),
        ).values(),
    ].sort((x, y) => `${x[0]}|${x[1]}`.localeCompare(`${y[0]}|${y[1]}`));
    const skeleton = new Set(skeletonPairs.map(([a, b]) => `${a}|${b}`));
    const targetV = vStructures(pairs, skeleton);
    const adjacency = new Map<string, Set<string>>(labels.map((label) => [label, new Set()]));
    for (const [a, b] of skeletonPairs) {
        adjacency.get(a)!.add(b);
        adjacency.get(b)!.add(a);
    }
    const valid: Array<Array<"ab" | "ba">> = [];
    for (let mask = 0; mask < 1 << skeletonPairs.length; mask += 1) {
        const orientation = skeletonPairs.map((_, i) => ((mask & (1 << i)) === 0 ? "ab" : "ba"));
        const directed: Array<[string, string]> = skeletonPairs.map(([a, b], i) =>
            orientation[i] === "ab" ? [a, b] : [b, a],
        );
        if (!isAcyclic(labels, directed)) continue;
        const colliders = vStructures(directed, skeleton);
        if (colliders.size !== targetV.size) continue;
        if ([...targetV].every((key) => colliders.has(key))) valid.push(orientation);
    }
    const result = new Map<string, string>();
    skeletonPairs.forEach(([a, b], i) => {
        const directions = new Set(valid.map((orientation) => orientation[i]));
        const key = `${a}|${b}`;
        if (directions.size === 1) {
            result.set(key, directions.has("ab") ? `${a}>${b}` : `${b}>${a}`);
        } else {
            result.set(key, `${a}-${b}`);
        }
    });
    return result;
}

function isAcyclic(labels: string[], directed: Array<[string, string]>): boolean {
    const indegree = new Map<string, number>(labels.map((label) => [label, 0]));
    const out = new Map<string, string[]>(labels.map((label) => [label, []]));
    for (const [a, b] of directed) {
        indegree.set(b, (indegree.get(b) ?? 0) + 1);
        out.get(a)!.push(b);
    }
    const queue = labels.filter((label) => indegree.get(label) === 0);
    let seen = 0;
    while (queue.length > 0) {
        const u = queue.shift()!;
        seen += 1;
        for (const v of out.get(u)!) {
            indegree.set(v, indegree.get(v)! - 1);
            if (indegree.get(v) === 0) queue.push(v);
        }
    }
    return seen === labels.length;
}

describe("CPDAG (Essential Graph)", () => {
    it("matches a brute-force Markov equivalence oracle", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const actual = new Map<string, string>();
        for (const entry of meta.cpdag ?? []) {
            const match = /^(\w+)([>-])(\w+)$/.exec(entry);
            expect(match).not.toBeNull();
            const [, a, mark, b] = match!;
            const key = [a!, b!].sort().join("|");
            actual.set(
                key,
                mark === "-" ? `${[a!, b!].sort()[0]}-${[a!, b!].sort()[1]}` : `${a}>${b}`,
            );
        }
        expect(actual).toEqual(oracleCpdag(input.edges));
        expect(meta.directed! + meta.undirected!).toBe(actual.size);
    });

    it("keeps every compelled edge consistent with the input DAG", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const original = new Map(
            input.edges.map(([a, b]) => [[a, b].sort().join("|"), `${a}>${b}`]),
        );
        for (const entry of meta.cpdag ?? []) {
            if (!entry.includes(">")) continue;
            const [from, to] = entry.split(">");
            const key = [from!, to!].sort().join("|");
            expect(original.get(key)).toBe(`${from}>${to}`);
        }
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
