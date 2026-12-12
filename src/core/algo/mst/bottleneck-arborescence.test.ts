/**
 * bottleneck-arborescence.test.ts – Contract and brute-force optimum checks.
 */

import { describe, expect, it } from "vitest";
import bottleneck from "./bottleneck-arborescence";

type Config = { vertices: string[]; edges: Array<[string, string, number]>; root: string };

const config = bottleneck.defaultInput as Config;
const collect = () => [...bottleneck.run(bottleneck.defaultInput)];

const bruteForceOptimum = (): number => {
    const others = config.vertices.filter((vertex) => vertex !== config.root);
    const incoming = others.map((vertex) =>
        config.edges
            .map((edge, index) => ({ edge, index }))
            .filter(({ edge }) => edge[1] === vertex)
            .map(({ index }) => index),
    );
    let best = Infinity;
    const assignment = new Array<number>(others.length).fill(-1);
    const check = (): void => {
        const parentEdge = new Map<string, number>();
        others.forEach((vertex, index) => parentEdge.set(vertex, assignment[index] as number));
        let worst = 0;
        for (const vertex of others) {
            const seen = new Set<string>();
            let cursor = vertex;
            while (cursor !== config.root) {
                if (seen.has(cursor) || !parentEdge.has(cursor)) {
                    return;
                }
                seen.add(cursor);
                const edge = parentEdge.get(cursor) as number;
                worst = Math.max(worst, config.edges[edge]?.[2] ?? 0);
                cursor = config.edges[edge]?.[0] as string;
            }
        }
        best = Math.min(best, worst);
    };
    const walk = (index: number): void => {
        if (index === others.length) {
            check();
            return;
        }
        for (const edge of incoming[index] ?? []) {
            assignment[index] = edge;
            walk(index + 1);
        }
    };
    walk(0);
    return best;
};

describe("Minimum Bottleneck Arborescence", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.description).toBe("string");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(bottleneck.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("matches the brute-force minimum bottleneck", () => {
        const optimum = bruteForceOptimum();
        expect(Number.isFinite(optimum)).toBe(true);
        const final = collect().at(-1);
        expect(final?.meta.threshold).toBe(optimum);
        const tree = final?.edges.filter((edge) => edge.state === "sorted") ?? [];
        expect(tree.length).toBe(config.vertices.length - 1);
        const worst = Math.max(
            ...tree.map((edge) => Number(edge.label)),
        );
        expect(worst).toBe(optimum);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (bottleneck.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("terminates with a bounded number of frames", () => {
        expect(collect().length).toBeLessThan(500);
    });
});
