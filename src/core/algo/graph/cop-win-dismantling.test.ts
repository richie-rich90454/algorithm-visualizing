import { describe, expect, it } from "vitest";
import mod from "./cop-win-dismantling";

interface Frame {
    meta: Record<string, unknown>;
    entities: unknown[];
    edges: unknown[];
    layout: string;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

function adjacencyOf(graph: Record<string, string[]>): Map<string, Set<string>> {
    const adjacency = new Map<string, Set<string>>();
    for (const v of Object.keys(graph)) adjacency.set(v, new Set());
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            if (!adjacency.has(v)) adjacency.set(v, new Set());
            adjacency.get(u)?.add(v);
            adjacency.get(v)?.add(u);
        }
    }
    return adjacency;
}

/** Replay the removal order and check each removed vertex was really dominated. */
function verifyDismantling(graph: Record<string, string[]>, order: string[]): void {
    const adjacency = adjacencyOf(graph);
    const alive = new Set(adjacency.keys());
    for (const v of order) {
        expect(alive.has(v)).toBe(true);
        const closedV = new Set([v, ...[...(adjacency.get(v) ?? [])].filter((x) => alive.has(x))]);
        let dominated = false;
        for (const u of alive) {
            if (u === v) continue;
            const closedU = new Set([
                u,
                ...[...(adjacency.get(u) ?? [])].filter((x) => alive.has(x)),
            ]);
            if ([...closedV].every((x) => closedU.has(x))) {
                dominated = true;
                break;
            }
        }
        expect(dominated).toBe(true);
        alive.delete(v);
    }
}

describe("Cop-Win Dismantling", () => {
    it("emits graph frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
        }
    });

    it("classifies known graphs", () => {
        const cases: Array<[Record<string, string[]>, boolean]> = [
            [{ A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] }, true], // tree
            [{ A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] }, false], // C4
            [{ A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] }, false], // C5
            [
                { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
                true,
            ], // K4
            [{ A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] }, true], // star
        ];
        for (const [graph, expected] of cases) {
            const all = frames({ graph });
            expect(all[all.length - 1].meta.copWin).toBe(expected);
        }
    });

    it("removed vertices are genuinely dominated", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const order = String(finalMeta(mod.defaultInput, "order")).split(",").filter(Boolean);
        verifyDismantling(graph, order);
        expect(finalMeta(mod.defaultInput, "copWin")).toBe(true);
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "order")).toBe(finalMeta(mod.defaultInput, "order"));
        expect(finalMeta(mod.defaultInput, "copWin")).toBe(finalMeta(mod.defaultInput, "copWin"));
    });
});
