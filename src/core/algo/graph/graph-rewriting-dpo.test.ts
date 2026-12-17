import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import dpo from "./graph-rewriting-dpo";

const VALID = new Set([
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

const HOST = {
    vertices: ["A", "B", "C", "D", "E"],
    edges: [
        ["A", "B"],
        ["B", "C"],
        ["C", "A"],
        ["C", "D"],
        ["D", "E"],
    ] as Array<[string, string]>,
};
const LEFT = { vertices: ["x", "y"], edges: [["x", "y"]] as Array<[string, string]> };
const KEEP = { vertices: ["x"], edges: [] as Array<[string, string]> };
const RIGHT = { vertices: ["x", "z"], edges: [["x", "z"]] as Array<[string, string]> };

const key = (u: string, v: string) => (u < v ? `${u}|${v}` : `${v}|${u}`);

/** Independent oracle: enumerate valid matches and apply the DPO set formula. */
function oracle(): { results: string[]; matches: Array<Record<string, string>> } {
    const hostEdges = new Set(HOST.edges.map(([u, v]) => key(u, v)));
    const keepVertices = new Set(KEEP.vertices);
    const keepEdges = new Set(KEEP.edges.map(([u, v]) => key(u, v)));
    const matches: Array<Record<string, string>> = [];
    const results: string[] = [];

    const candidate = (map: Record<string, string>, used: Set<string>, i: number): void => {
        if (i === LEFT.vertices.length) {
            if (!LEFT.edges.every(([u, v]) => hostEdges.has(key(map[u]!, map[v]!)))) return;
            const matchedEdges = new Set(LEFT.edges.map(([u, v]) => key(map[u]!, map[v]!)));
            const deleted = LEFT.vertices.filter((v) => !keepVertices.has(v)).map((v) => map[v]!);
            const dangling = deleted.some((vertex) =>
                HOST.edges.some(
                    ([u, v]) => (u === vertex || v === vertex) && !matchedEdges.has(key(u, v)),
                ),
            );
            if (dangling) return;
            matches.push({ ...map });
            const vertices = new Set(HOST.vertices.filter((v) => !deleted.includes(v)));
            const edges = new Set(
                HOST.edges
                    .map(([u, v]) => key(u, v))
                    .filter((e) => {
                        const [u, v] = e.split("|") as [string, string];
                        return (
                            !deleted.includes(u) &&
                            !deleted.includes(v) &&
                            !LEFT.edges.some(
                                ([a, b]) =>
                                    !keepEdges.has(key(a, b)) && key(map[a]!, map[b]!) === e,
                            )
                        );
                    }),
            );
            for (const vertex of RIGHT.vertices) {
                if (!keepVertices.has(vertex)) vertices.add(vertex);
            }
            for (const [u, v] of RIGHT.edges) {
                if (keepEdges.has(key(u, v))) continue;
                const a = keepVertices.has(u) ? map[u]! : u;
                const b = keepVertices.has(v) ? map[v]! : v;
                edges.add(key(a, b));
            }
            results.push(`${[...vertices].sort().join(",")}::${[...edges].sort().join(",")}`);
            return;
        }
        const vertex = LEFT.vertices[i]!;
        for (const target of HOST.vertices) {
            if (used.has(target)) continue;
            used.add(target);
            map[vertex] = target;
            candidate(map, used, i + 1);
            delete map[vertex];
            used.delete(target);
        }
    };
    candidate({}, new Set(), 0);
    return { results: results.sort(), matches };
}

let cached: VisualFrame[] | null = null;

function frames(): VisualFrame[] {
    if (cached === null) {
        cached = [...dpo.run(dpo.defaultInput)];
    }
    return cached;
}

describe("GraphRewritingDPO", () => {
    it("produces one of the results the DPO oracle computes", () => {
        const expected = oracle();
        const last = frames()[frames().length - 1]!;
        const vertices = (last.meta.resultVertices as string[]).join(",");
        const edges = (last.meta.resultEdges as string[]).join(",");
        expect(expected.results).toContain(`${vertices}::${edges}`);
        expect(expected.matches.length).toBeGreaterThan(0);
    });

    it("the reported match is injective and edge preserving", () => {
        const last = frames()[frames().length - 1]!;
        const match = last.meta.match as Record<string, string> | undefined;
        if (!match) return;
        const targets = Object.values(match);
        expect(new Set(targets).size).toBe(targets.length);
        for (const [u, v] of LEFT.edges) {
            const exists = HOST.edges.some(([a, b]) => key(a, b) === key(match[u]!, match[v]!));
            expect(exists).toBe(true);
        }
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = dpo.pseudocode!.length;
        expect(lines).toBeGreaterThanOrEqual(5);
        expect(lines).toBeLessThanOrEqual(12);
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < dpo.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...dpo.run(dpo.defaultInput)];
        const second = [...dpo.run(dpo.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
