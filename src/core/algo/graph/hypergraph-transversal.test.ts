import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import hypergraphTransversal from "./hypergraph-transversal";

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

/** Independent oracle: filter all subsets down to the minimal hitting sets. */
function referenceTransversals(hyperedges: string[][]): string[][] {
    const vertices = [...new Set(hyperedges.flat())].sort();
    const n = vertices.length;
    const hits = (mask: number): boolean =>
        hyperedges.every((edge) =>
            edge.some((label) => (mask & (1 << vertices.indexOf(label))) !== 0),
        );
    const result: string[][] = [];
    for (let mask = 0; mask < 1 << n; mask += 1) {
        if (!hits(mask)) {
            continue;
        }
        let minimal = true;
        for (let bit = 0; bit < n && minimal; bit += 1) {
            if ((mask & (1 << bit)) !== 0 && hits(mask ^ (1 << bit))) {
                minimal = false;
            }
        }
        if (minimal) {
            result.push(vertices.filter((_, i) => (mask & (1 << i)) !== 0));
        }
    }
    return result;
}

const key = (set: string[]): string => [...set].sort().join(",");
const keys = (family: string[][]): string[] => family.map(key).sort();

function collect(input: unknown): VisualFrame[] {
    return [...hypergraphTransversal.run(input)];
}

describe("Hypergraph Transversal", () => {
    it("matches a brute-force minimal hitting-set enumeration", () => {
        let seed = 5150;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const alphabet = ["A", "B", "C", "D", "E"];
        for (let trial = 0; trial < 15; trial += 1) {
            const n = 2 + (rand() % 4);
            const edges: string[][] = [];
            const edgeCount = 1 + (rand() % 4);
            for (let e = 0; e < edgeCount; e += 1) {
                const size = 1 + (rand() % 3);
                const edge = new Set<string>();
                for (let s = 0; s < size; s += 1) {
                    edge.add(alphabet[rand() % n] as string);
                }
                edges.push([...edge]);
            }
            const frames = collect({ hyperedges: edges });
            const last = frames[frames.length - 1];
            expect(keys(last?.meta.transversals as string[][])).toEqual(
                keys(referenceTransversals(edges)),
            );
        }
    });

    it("returns the three pairwise hitting sets for a triangle of edges", () => {
        const frames = collect(hypergraphTransversal.defaultInput);
        const last = frames[frames.length - 1];
        expect(keys(last?.meta.transversals as string[][])).toEqual(["A,B", "A,C", "B,C"]);
    });

    it("reports no transversal when a hyperedge is empty", () => {
        const frames = collect({ hyperedges: [["A"], []] });
        const last = frames[frames.length - 1];
        expect(last?.meta.count).toBe(0);
        expect(last?.meta.transversals).toEqual([]);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(hypergraphTransversal.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(hypergraphTransversal.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(VALID_STATES.has(entity.state)).toBe(true);
                expect(entity.metadata.row).toBeDefined();
                expect(entity.metadata.col).toBeDefined();
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(hypergraphTransversal.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(hypergraphTransversal.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(hypergraphTransversal.defaultInput))).toBe(
            JSON.stringify(collect(hypergraphTransversal.defaultInput)),
        );
    });
});
