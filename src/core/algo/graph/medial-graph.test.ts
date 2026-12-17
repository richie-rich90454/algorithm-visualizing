import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import medialGraph from "./medial-graph";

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

function collect(input: unknown): VisualFrame[] {
    return [...medialGraph.run(input)];
}

describe("MedialGraphConstruction", () => {
    it("emits well-formed graph frames and terminates", () => {
        let index = 0;
        for (const frame of medialGraph.run(medialGraph.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(medialGraph.pseudocode!.length);

            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
            index += 1;
        }
        expect(index).toBeGreaterThan(0);
    });

    it("references every pseudocode line from at least one frame", () => {
        const referenced = new Set<number>();
        for (const frame of medialGraph.run(medialGraph.defaultInput)) {
            referenced.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < medialGraph.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("builds the octahedron as the medial graph of K4 (independent oracle)", () => {
        const frames = collect(medialGraph.defaultInput);
        const final = frames[frames.length - 1];
        expect(final.meta.medialVertices).toBe(6);
        expect(final.meta.medialEdges).toBe(12);

        const medialNodes = final.entities
            .filter((entity) => entity.metadata.kind === "medial")
            .map((entity) => entity.id);
        expect(medialNodes.length).toBe(6);

        const medialEdges = final.edges.filter((edge) => edge.id.startsWith("medial-edge-"));
        expect(medialEdges.length).toBe(12);

        const degree = new Map<string, number>();
        const neighbors = new Map<string, Set<string>>();
        for (const id of medialNodes) {
            degree.set(id, 0);
            neighbors.set(id, new Set());
        }
        for (const edge of medialEdges) {
            degree.set(edge.sourceId, (degree.get(edge.sourceId) ?? 0) + 1);
            degree.set(edge.targetId, (degree.get(edge.targetId) ?? 0) + 1);
            neighbors.get(edge.sourceId)?.add(edge.targetId);
            neighbors.get(edge.targetId)?.add(edge.sourceId);
        }
        for (const id of medialNodes) {
            expect(degree.get(id)).toBe(4);
            expect(neighbors.get(id)?.size).toBe(4);
        }

        // The octahedron is K(2,2,2): its complement is a perfect matching.
        const nonNeighbors = new Map<string, string>();
        for (const a of medialNodes) {
            for (const b of medialNodes) {
                if (a !== b && !neighbors.get(a)?.has(b)) {
                    expect(nonNeighbors.has(a)).toBe(false);
                    nonNeighbors.set(a, b);
                }
            }
        }
        for (const [a, b] of nonNeighbors) {
            expect(nonNeighbors.get(b)).toBe(a);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect(medialGraph.defaultInput))).toBe(
            JSON.stringify(collect(medialGraph.defaultInput)),
        );
    });
});
