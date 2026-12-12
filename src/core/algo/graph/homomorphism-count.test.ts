import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import homomorphism from "./homomorphism-count";

function collect(input: unknown): VisualFrame[] {
    return [...homomorphism.run(input)];
}

function bruteForce(adjacency: Record<string, string[]>, target: Record<string, string[]>): number {
    const vertices = Object.keys(adjacency);
    const targets = Object.keys(target);
    const image = new Map<string, string>();
    let count = 0;

    const valid = (): boolean => {
        for (const u of vertices) {
            for (const v of adjacency[u] ?? []) {
                if (!(target[image.get(u) as string] ?? []).includes(image.get(v) as string)) {
                    return false;
                }
            }
        }
        return true;
    };

    const assign = (index: number): void => {
        if (index === vertices.length) {
            if (valid()) {
                count += 1;
            }
            return;
        }
        for (const candidate of targets) {
            image.set(vertices[index] as string, candidate);
            assign(index + 1);
        }
        image.delete(vertices[index] as string);
    };

    assign(0);
    return count;
}

function symmetric(ids: string[], edges: Array<[string, string]>): Record<string, string[]> {
    const adjacency: Record<string, string[]> = Object.fromEntries(ids.map((id) => [id, []]));
    for (const [u, v] of edges) {
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }
    return adjacency;
}

describe("Homomorphism Count", () => {
    it("matches the brute-force oracle on random small pairs", () => {
        let seed = 20261212;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 30; trial += 1) {
            const n = 1 + (rand() % 4);
            const h = 1 + (rand() % 3);
            const sourceIds = Array.from({ length: n }, (_, i) => `s${i}`);
            const targetIds = Array.from({ length: h }, (_, i) => `t${i}`);
            const sourceEdges: Array<[string, string]> = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 2 === 0) {
                        sourceEdges.push([sourceIds[i] as string, sourceIds[j] as string]);
                    }
                }
            }
            const targetEdges: Array<[string, string]> = [];
            for (let i = 0; i < h; i += 1) {
                for (let j = i + 1; j < h; j += 1) {
                    if (rand() % 2 === 0) {
                        targetEdges.push([targetIds[i] as string, targetIds[j] as string]);
                    }
                }
            }
            const source = symmetric(sourceIds, sourceEdges);
            const goal = symmetric(targetIds, targetEdges);
            const expected = bruteForce(source, goal);
            expect(collect({ graph: source, target: goal }).at(-1)?.meta.final).toBe(expected);
        }
    });

    it("matches known closed forms", () => {
        const path4 = symmetric(
            ["a", "b", "c", "d"],
            [
                ["a", "b"],
                ["b", "c"],
                ["c", "d"],
            ],
        );
        const cycle4 = symmetric(
            ["0", "1", "2", "3"],
            [
                ["0", "1"],
                ["1", "2"],
                ["2", "3"],
                ["3", "0"],
            ],
        );
        const triangle = symmetric(
            ["0", "1", "2"],
            [
                ["0", "1"],
                ["1", "2"],
                ["2", "0"],
            ],
        );
        const single = symmetric(["only"], []);
        const edgeless3 = symmetric(["0", "1", "2"], []);
        const k2 = symmetric(["0", "1"], [["0", "1"]]);
        const path3 = symmetric(
            ["a", "b", "c"],
            [
                ["a", "b"],
                ["b", "c"],
            ],
        );

        expect(collect({ graph: path4, target: cycle4 }).at(-1)?.meta.final).toBe(32);
        expect(collect({ graph: path4, target: single }).at(-1)?.meta.final).toBe(0);
        expect(collect({ graph: edgeless3, target: single }).at(-1)?.meta.final).toBe(1);
        expect(collect({ graph: edgeless3, target: edgeless3 }).at(-1)?.meta.final).toBe(3 ** 3);
        expect(collect({ graph: path3, target: k2 }).at(-1)?.meta.final).toBe(2);
        expect(collect({ graph: triangle, target: k2 }).at(-1)?.meta.final).toBe(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(homomorphism.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(homomorphism.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(homomorphism.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(homomorphism.defaultInput);
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(homomorphism.defaultInput)));
    });
});
