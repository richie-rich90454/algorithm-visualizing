import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import perfectPhylogeny from "./perfect-phylogeny";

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

/** Decode a Pruefer sequence into the edge list of a labeled tree. */
function treeFromPrufer(seq: number[], n: number): Array<[number, number]> {
    const degree = Array<number>(n).fill(1);
    for (const x of seq) {
        degree[x] = (degree[x] ?? 0) + 1;
    }
    const edges: Array<[number, number]> = [];
    for (const x of seq) {
        let leaf = -1;
        for (let i = 0; i < n; i += 1) {
            if (degree[i] === 1) {
                leaf = i;
                break;
            }
        }
        edges.push([leaf, x]);
        degree[leaf] = 0;
        degree[x] = (degree[x] ?? 0) - 1;
    }
    const rest: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (degree[i] === 1) {
            rest.push(i);
        }
    }
    edges.push([rest[0] as number, rest[1] as number]);
    return edges;
}

/** Independent oracle: enumerate every labeled tree and test each character. */
function referenceFeasible(taxa: string[], matrix: number[][]): boolean {
    const n = taxa.length;
    const characters = Math.max(0, ...matrix.map((row) => row.length));
    const sets: number[][] = [];
    for (let c = 0; c < characters; c += 1) {
        sets.push(taxa.map((_, t) => t).filter((t) => matrix[t]?.[c] === 1));
    }
    if (n === 1) {
        return true;
    }
    const total = n ** (n - 2);
    for (let code = 0; code < total; code += 1) {
        const seq: number[] = [];
        let value = code;
        for (let i = 0; i < n - 2; i += 1) {
            seq.push(value % n);
            value = Math.floor(value / n);
        }
        const edges = treeFromPrufer(seq, n);
        const connected = sets.every((set) => {
            if (set.length <= 1) {
                return true;
            }
            const inside = edges.filter(([u, v]) => set.includes(u) && set.includes(v)).length;
            return inside === set.length - 1;
        });
        if (connected) {
            return true;
        }
    }
    return false;
}

function collect(input: unknown): VisualFrame[] {
    return [...perfectPhylogeny.run(input)];
}

function lastFrame(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

describe("Perfect Phylogeny", () => {
    it("matches the exhaustive tree oracle on random binary matrices", () => {
        let seed = 98765;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const alphabet = ["A", "B", "C", "D", "E"];
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 3 + (rand() % 3);
            const taxa = alphabet.slice(0, n);
            const characters = 2 + (rand() % 3);
            const matrix = taxa.map(() =>
                Array.from({ length: characters }, () => (rand() % 2 === 0 ? 1 : 0)),
            );
            const frames = collect({ taxa, matrix });
            expect(lastFrame(frames).meta.feasible).toBe(referenceFeasible(taxa, matrix));
        }
    });

    it("detects a four-gamete conflict", () => {
        const frames = collect({
            taxa: ["A", "B", "C", "D"],
            matrix: [
                [1, 0],
                [1, 1],
                [0, 1],
                [0, 0],
            ],
        });
        expect(lastFrame(frames).meta.feasible).toBe(false);
    });

    it("builds a tree where every character changes exactly once", () => {
        const frames = collect(perfectPhylogeny.defaultInput);
        const last = lastFrame(frames);
        expect(last.meta.feasible).toBe(true);

        const { taxa, matrix } = perfectPhylogeny.defaultInput as {
            taxa: string[];
            matrix: number[][];
        };
        const parent = new Map<string, string>();
        for (const edge of last.edges) {
            parent.set(edge.targetId, edge.sourceId);
        }
        const root = last.entities.find((entity) => !parent.has(entity.id));
        expect(root).toBeDefined();
        const children = new Map<string, string[]>();
        for (const [child, par] of parent) {
            const bucket = children.get(par) ?? [];
            bucket.push(child);
            children.set(par, bucket);
        }
        const taxaUnder = (id: string): string[] => {
            const label = last.entities.find((entity) => entity.id === id)?.label ?? "";
            const result = taxa.includes(label) ? [label] : [];
            for (const kid of children.get(id) ?? []) {
                result.push(...taxaUnder(kid));
            }
            return result;
        };
        for (let c = 0; c < matrix[0]!.length; c += 1) {
            const expected = taxa.filter((_, t) => matrix[t]?.[c] === 1);
            if (expected.length === 0) {
                continue;
            }
            const edge = last.edges.find((candidate) =>
                candidate.label.split(",").includes(`c${c}`),
            );
            expect(edge).toBeDefined();
            expect(taxaUnder(edge!.targetId).sort()).toEqual([...expected].sort());
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(perfectPhylogeny.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(perfectPhylogeny.pseudocode!.length);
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
        expect(lines.size).toBe(perfectPhylogeny.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(perfectPhylogeny.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(perfectPhylogeny.defaultInput))).toBe(
            JSON.stringify(collect(perfectPhylogeny.defaultInput)),
        );
    });
});
