import { describe, expect, it } from "vitest";
import { makeGraphEdges, makeGraphNodes, makeWeightedEdges } from "./graph-util";

describe("graph helpers", () => {
    it("builds one idle node per vertex label", () => {
        const nodes = makeGraphNodes(["A", "B"]);
        expect(nodes.map((node) => node.id)).toEqual(["node-A", "node-B"]);
        expect(nodes.every((node) => node.type === "node" && node.state === "unvisited")).toBe(
            true,
        );
    });

    it("never emits two edges with the same id for parallel adjacency entries", () => {
        const edges = makeGraphEdges({ A: ["B", "B", "C"], B: ["A"] });
        const ids = edges.map((edge) => edge.id);
        expect(ids).toEqual(["edge-A-B", "edge-A-C", "edge-B-A"]);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it("labels weighted edges with their weight and deduplicates ids", () => {
        const edges = makeWeightedEdges({
            A: [
                ["B", 4],
                ["B", 7],
            ],
        });
        expect(edges).toHaveLength(1);
        expect(edges[0]?.label).toBe("4");
    });
});
