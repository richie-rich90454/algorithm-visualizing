import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import szemeredi from "./szemeredi-regularity-partition";

const VALID_STATES = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function adjacencyOf(graph: Record<string, string[]>): Map<string, Set<string>> {
    const adjacency = new Map<string, Set<string>>();
    for (const [u, list] of Object.entries(graph)) {
        const set = adjacency.get(u) ?? new Set<string>();
        for (const v of list) {
            set.add(v);
            const back = adjacency.get(v) ?? new Set<string>();
            back.add(u);
            adjacency.set(v, back);
        }
        adjacency.set(u, set);
    }
    return adjacency;
}

function edgeCount(adjacency: Map<string, Set<string>>, left: string[], right: string[]): number {
    let count = 0;
    for (const u of left) {
        for (const v of right) {
            if (adjacency.get(u)?.has(v)) {
                count += 1;
            }
        }
    }
    return count;
}

/** Independent check of the definition of an ε-regular pair. */
function isRegularPair(
    adjacency: Map<string, Set<string>>,
    left: string[],
    right: string[],
    epsilon: number,
): boolean {
    const density = edgeCount(adjacency, left, right) / (left.length * right.length);
    for (let x = 1; x < 1 << left.length; x += 1) {
        const subLeft = left.filter((_, i) => (x >> i) & 1);
        for (let y = 1; y < 1 << right.length; y += 1) {
            const subRight = right.filter((_, i) => (y >> i) & 1);
            const subDensity =
                edgeCount(adjacency, subLeft, subRight) / (subLeft.length * subRight.length);
            if (Math.abs(subDensity - density) > epsilon + 1e-12) {
                return false;
            }
        }
    }
    return true;
}

function collect(input: unknown): VisualFrame[] {
    return [...szemeredi.run(input)];
}

describe("Szemerédi Regularity Partition", () => {
    it("produces an ε-regular partition of every vertex", () => {
        const { graph, epsilon } = szemeredi.defaultInput as {
            graph: Record<string, string[]>;
            epsilon: number;
        };
        const frames = collect(szemeredi.defaultInput);
        const last = frames[frames.length - 1];
        const parts = last?.meta.partition as string[][];
        const flat = parts.flat();
        expect([...flat].sort()).toEqual(Object.keys(graph).sort());
        expect(new Set(flat).size).toBe(flat.length);

        const adjacency = adjacencyOf(graph);
        let independentIrregular = 0;
        for (let i = 0; i < parts.length; i += 1) {
            for (let j = i + 1; j < parts.length; j += 1) {
                if (
                    !isRegularPair(adjacency, parts[i] as string[], parts[j] as string[], epsilon)
                ) {
                    independentIrregular += 1;
                }
            }
        }
        expect(independentIrregular).toBe(last?.meta.irregularPairs as number);
        expect(independentIrregular).toBeLessThanOrEqual(epsilon * parts.length ** 2);
    });

    it("only splits the initial parts", () => {
        const initial = (szemeredi.defaultInput as { partition: string[][] }).partition;
        const frames = collect(szemeredi.defaultInput);
        const parts = frames[frames.length - 1]?.meta.partition as string[][];
        for (const part of parts) {
            expect(initial.some((parent) => part.every((v) => parent.includes(v)))).toBe(true);
        }
    });

    it("accepts any partition of a complete graph immediately", () => {
        const graph: Record<string, string[]> = {};
        const labels = ["A", "B", "C", "D", "E"];
        for (const v of labels) {
            graph[v] = labels.filter((w) => w !== v);
        }
        const frames = collect({
            graph,
            epsilon: 0.2,
            partition: [
                ["A", "B"],
                ["C", "D", "E"],
            ],
        });
        const last = frames[frames.length - 1];
        expect(last?.meta.irregularPairs).toBe(0);
        expect(last?.meta.parts).toBe(2);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(szemeredi.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(szemeredi.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(szemeredi.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(szemeredi.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(szemeredi.defaultInput))).toBe(
            JSON.stringify(collect(szemeredi.defaultInput)),
        );
    });
});
