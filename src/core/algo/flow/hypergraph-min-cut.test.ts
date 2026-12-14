/**
 * hypergraph-min-cut.test.ts - Independent subset-enumeration oracle, cut
 * validity, frame contract, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hypergraph-min-cut";

interface Hyperedge {
    vertices: string[];
    weight: number;
}
interface Input {
    vertices: string[];
    hyperedges: Hyperedge[];
    source: string;
    sink: string;
}

function connected(input: Input, removed: Set<number>): boolean {
    const parent = new Map(input.vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };
    input.hyperedges.forEach((edge, index) => {
        if (removed.has(index)) return;
        const first = edge.vertices[0];
        if (first === undefined) return;
        for (const vertex of edge.vertices) {
            const a = find(first);
            const b = find(vertex);
            if (a !== b) parent.set(a, b);
        }
    });
    return find(input.source) === find(input.sink);
}

function oracle(input: Input): number {
    let best = Number.POSITIVE_INFINITY;
    const m = input.hyperedges.length;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        const removed = new Set<number>();
        let weight = 0;
        for (let i = 0; i < m; i += 1) {
            if (mask & (1 << i)) {
                removed.add(i);
                weight += input.hyperedges[i]!.weight;
            }
        }
        if (weight >= best) continue;
        if (!connected(input, removed)) best = weight;
    }
    return best;
}

function finalFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

describe("Hypergraph Minimum Cut", () => {
    const input = mod.defaultInput as Input;

    it("matches the subset-enumeration oracle", () => {
        const expected = oracle(input);
        const last = finalFrame(input);
        expect(last.meta["cutWeight"]).toBe(expected);
        expect(last.meta["flow"]).toBe(expected);
    });

    it("reports a cut whose removal disconnects the source from the sink", () => {
        const last = finalFrame(input);
        const cut = (last.meta["cut"] as string[]).map((label) => Number(label.slice(1)));
        expect(connected(input, new Set(cut))).toBe(false);
    });

    it("matches the oracle on a hypergraph with a shared vertex", () => {
        const alternate: Input = {
            vertices: ["S", "A", "B", "T"],
            hyperedges: [
                { vertices: ["S", "A", "B"], weight: 2 },
                { vertices: ["A", "T"], weight: 3 },
                { vertices: ["B", "T"], weight: 1 },
            ],
            source: "S",
            sink: "T",
        };
        const expected = oracle(alternate);
        const last = finalFrame(alternate);
        expect(last.meta["cutWeight"]).toBe(expected);
        expect(last.meta["flow"]).toBe(expected);
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(typeof frame.meta).toBe("object");
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
