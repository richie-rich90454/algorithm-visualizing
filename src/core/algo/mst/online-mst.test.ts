/**
 * online-mst.test.ts – Kruskal oracle after every arrival, plus frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./online-mst";

type Edge = [string, string, number];

interface OnlineInput {
    vertices: string[];
    edges: Edge[];
}

/** Independent oracle: Kruskal on the first `count` arrivals. */
function kruskal(vertices: string[], edges: Edge[], count: number): number {
    const parent = new Map(vertices.map((vertex) => [vertex, vertex]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };
    let total = 0;
    const prefix = edges.slice(0, count).sort((a, b) => a[2] - b[2]);
    for (const [u, v, w] of prefix) {
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
            parent.set(ru, rv);
            total += w;
        }
    }
    return total;
}

describe("Online MST", () => {
    it("matches Kruskal after every prefix", () => {
        const input = mod.defaultInput as OnlineInput;
        const frames = [...mod.run(input)];
        const lastPerArrival = new Map<number, number>();
        for (const frame of frames) {
            const arrival = frame.meta["arrival"];
            if (typeof arrival === "number") {
                lastPerArrival.set(arrival, frame.meta["totalWeight"] as number);
            }
        }
        input.edges.forEach((_edge, index) => {
            expect(lastPerArrival.get(index), `prefix ${index + 1}`).toBe(
                kruskal(input.vertices, input.edges, index + 1),
            );
        });
    });

    it("matches Kruskal on generated sequences", () => {
        let seed = 777;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 4 + Math.floor(random() * 4);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: Edge[] = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (random() < 0.6) {
                        edges.push([
                            vertices[i] as string,
                            vertices[j] as string,
                            1 + Math.floor(random() * 9),
                        ]);
                    }
                }
            }
            const frames = [...mod.run({ vertices, edges })];
            const lastPerArrival = new Map<number, number>();
            for (const frame of frames) {
                const arrival = frame.meta["arrival"];
                if (typeof arrival === "number") {
                    lastPerArrival.set(arrival, frame.meta["totalWeight"] as number);
                }
            }
            edges.forEach((_edge, index) => {
                expect(lastPerArrival.get(index), `trial ${trial} prefix ${index + 1}`).toBe(
                    kruskal(vertices, edges, index + 1),
                );
            });
        }
    });

    it("keeps a spanning forest of the final graph", () => {
        const input = mod.defaultInput as OnlineInput;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const parent = new Map(input.vertices.map((vertex) => [vertex, vertex]));
        const find = (x: string): string => {
            let root = x;
            while (parent.get(root) !== root) {
                root = parent.get(root) as string;
            }
            return root;
        };
        for (const edge of final?.edges ?? []) {
            const u = edge.sourceId.replace("node-", "");
            const v = edge.targetId.replace("node-", "");
            parent.set(find(u), find(v));
        }
        const roots = new Set(input.vertices.map((vertex) => find(vertex)));
        expect(roots.size).toBe(1);
    });

    it("emits well-formed frames that use every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const pseudo = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudo.length);
            used.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
