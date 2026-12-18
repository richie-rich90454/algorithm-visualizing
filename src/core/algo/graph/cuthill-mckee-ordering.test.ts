import { describe, expect, it } from "vitest";
import mod from "./cuthill-mckee-ordering";

interface Frame {
    meta: Record<string, unknown>;
    entities: Array<{ state: string }>;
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

function pathGraph(n: number): Record<string, string[]> {
    const graph: Record<string, string[]> = {};
    for (let i = 0; i < n; i++) {
        const neighbors: string[] = [];
        if (i > 0) neighbors.push(`v${i - 1}`);
        if (i < n - 1) neighbors.push(`v${i + 1}`);
        graph[`v${i}`] = neighbors;
    }
    return graph;
}

describe("Cuthill–McKee Ordering", () => {
    it("emits graph frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
        }
    });

    it("produces a permutation of every vertex", () => {
        const order = String(finalMeta(mod.defaultInput, "order")).split(",");
        const vertices = ["A", "B", "C", "D", "E", "F", "G"];
        expect([...order].sort()).toEqual(vertices);
        expect(new Set(order).size).toBe(order.length);
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "order")).toBe(finalMeta(mod.defaultInput, "order"));
        expect(finalMeta(mod.defaultInput, "bandwidth")).toBe(
            finalMeta(mod.defaultInput, "bandwidth"),
        );
    });

    it("gives bandwidth 1 on a path", () => {
        expect(finalMeta({ graph: pathGraph(7) }, "bandwidth")).toBe(1);
    });

    it("never reports a negative bandwidth and uses only known node states", () => {
        const states = new Set([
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
        for (const frame of frames(mod.defaultInput)) {
            for (const entity of frame.entities) expect(states.has(entity.state)).toBe(true);
        }
        expect(Number(finalMeta(mod.defaultInput, "bandwidth"))).toBeGreaterThanOrEqual(1);
    });
});
