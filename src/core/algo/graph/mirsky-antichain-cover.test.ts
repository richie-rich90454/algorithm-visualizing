import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mirsky from "./mirsky-antichain-cover";

function collect(input: unknown): VisualFrame[] {
    return [...mirsky.run(input)];
}

/** Transitive closure of a DAG, used by the brute-force chain oracle. */
function reachability(adjacency: Record<string, string[]>): Map<string, Set<string>> {
    const vertices = Object.keys(adjacency);
    const reach = new Map<string, Set<string>>(vertices.map((vertex) => [vertex, new Set()]));
    for (const vertex of vertices) {
        const stack = [...(adjacency[vertex] ?? [])];
        const seen = new Set<string>();
        while (stack.length > 0) {
            const next = stack.pop() as string;
            if (seen.has(next)) {
                continue;
            }
            seen.add(next);
            stack.push(...(adjacency[next] ?? []));
        }
        reach.set(vertex, seen);
    }
    return reach;
}

/** Brute force: largest subset that is a chain. */
function longestChain(adjacency: Record<string, string[]>): number {
    const vertices = Object.keys(adjacency);
    const reach = reachability(adjacency);
    let best = 0;
    for (let mask = 1; mask < 1 << vertices.length; mask += 1) {
        const members = vertices.filter((_, index) => (mask >> index) & 1);
        let chain = true;
        for (let i = 0; i < members.length && chain; i += 1) {
            for (let j = i + 1; j < members.length; j += 1) {
                const a = members[i] as string;
                const b = members[j] as string;
                if (!reach.get(a)?.has(b) && !reach.get(b)?.has(a)) {
                    chain = false;
                    break;
                }
            }
        }
        if (chain) {
            best = Math.max(best, members.length);
        }
    }
    return best;
}

function checkCover(
    adjacency: Record<string, string[]>,
    groups: string[],
): { covered: boolean; antichains: boolean } {
    const vertices = Object.keys(adjacency);
    const reach = reachability(adjacency);
    const flat = groups.flatMap((group) => (group === "" ? [] : group.split(",")));
    const covered = flat.length === vertices.length && new Set(flat).size === vertices.length;
    let antichains = true;
    for (const group of groups) {
        const members = group === "" ? [] : group.split(",");
        for (let i = 0; i < members.length; i += 1) {
            for (let j = i + 1; j < members.length; j += 1) {
                const a = members[i] as string;
                const b = members[j] as string;
                if (reach.get(a)?.has(b) || reach.get(b)?.has(a)) {
                    antichains = false;
                }
            }
        }
    }
    return { covered, antichains };
}

describe("Mirsky Antichain Cover", () => {
    it("matches the brute-force longest chain on random DAGs", () => {
        let seed = 20261212;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const n = 1 + (rand() % 7);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const adjacency: Record<string, string[]> = Object.fromEntries(
                ids.map((id) => [id, []]),
            );
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 3 === 0) {
                        adjacency[ids[i] as string]?.push(ids[j] as string);
                    }
                }
            }
            const last = collect({ graph: adjacency }).at(-1) as VisualFrame;
            const height = longestChain(adjacency);
            expect(last.meta.final).toBe(height);
            const groups = last.meta.groups as string[];
            expect(groups.length).toBe(height);
            const report = checkCover(adjacency, groups);
            expect(report.covered).toBe(true);
            expect(report.antichains).toBe(true);
        }
    });

    it("handles chains and antichains", () => {
        const chain = { a: ["b"], b: ["c"], c: ["d"], d: [] };
        const antichain = { a: [], b: [], c: [], d: [] };
        expect(collect({ graph: chain }).at(-1)?.meta.final).toBe(4);
        expect(collect({ graph: antichain }).at(-1)?.meta.final).toBe(1);
        expect(longestChain(chain)).toBe(4);
        expect(longestChain(antichain)).toBe(1);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mirsky.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mirsky.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(mirsky.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mirsky.defaultInput);
        expect(first.length).toBeLessThan(100);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mirsky.defaultInput)));
    });
});
