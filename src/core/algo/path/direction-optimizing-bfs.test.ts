/**
 * direction-optimizing-bfs.test.ts – Plain BFS oracle and mode coverage.
 */

import { describe, expect, it } from "vitest";
import mod from "./direction-optimizing-bfs";

interface BfsInput {
    graph: Record<string, string[]>;
    start: string;
    alpha?: number;
}

/** Independent oracle: textbook queue-based BFS. */
function bfs(input: BfsInput): Record<string, number> {
    const dist: Record<string, number> = {};
    if (!(input.start in input.graph) && !Object.values(input.graph).flat().includes(input.start)) {
        return dist;
    }
    dist[input.start] = 0;
    const queue: string[] = [input.start];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const neighbor of input.graph[current] ?? []) {
            if (!(neighbor in dist)) {
                dist[neighbor] = (dist[current] as number) + 1;
                queue.push(neighbor);
            }
        }
    }
    return dist;
}

describe("Direction-Optimizing BFS", () => {
    it("matches the plain BFS oracle on the default input", () => {
        const input = mod.defaultInput as BfsInput;
        const frames = [...mod.run(input)];
        expect(frames[frames.length - 1]?.meta["distances"]).toEqual(bfs(input));
    });

    it("matches the oracle on generated graphs", () => {
        let seed = 9182;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const n = 5 + Math.floor(random() * 8);
            const vertices = Array.from({ length: n }, (_, i) => `v${i}`);
            const graph: Record<string, string[]> = {};
            for (const vertex of vertices) {
                graph[vertex] = [];
            }
            for (let i = 0; i < n; i += 1) {
                for (let j = 0; j < n; j += 1) {
                    if (i !== j && random() < 0.15) {
                        graph[vertices[i] as string]?.push(vertices[j] as string);
                    }
                }
            }
            const input: BfsInput = { graph, start: vertices[0] as string, alpha: 2 };
            const frames = [...mod.run(input)];
            expect(frames[frames.length - 1]?.meta["distances"], `trial ${trial}`).toEqual(
                bfs(input),
            );
        }
    });

    it("uses both search directions on the default input", () => {
        const modes = new Set(
            [...mod.run(mod.defaultInput)]
                .map((frame) => frame.meta["mode"])
                .filter((mode): mode is string => typeof mode === "string"),
        );
        expect(modes.has("top-down")).toBe(true);
        expect(modes.has("bottom-up")).toBe(true);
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
