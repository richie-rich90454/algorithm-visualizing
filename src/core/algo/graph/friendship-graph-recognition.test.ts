import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import friendshipRecognition from "./friendship-graph-recognition";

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
    return [...friendshipRecognition.run(input)];
}

function referenceAccepted(vertices: string[], edges: Array<[string, string]>): boolean {
    const neighbors = new Map<string, Set<string>>(vertices.map((vertex) => [vertex, new Set()]));
    for (const [a, b] of edges) {
        neighbors.get(a)?.add(b);
        neighbors.get(b)?.add(a);
    }
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            const common = [...(neighbors.get(vertices[i]) ?? [])].filter((candidate) =>
                neighbors.get(vertices[j])?.has(candidate),
            );
            if (common.length !== 1) return false;
        }
    }
    return true;
}

describe("FriendshipGraphRecognition", () => {
    it("emits well-formed graph frames and terminates", () => {
        let index = 0;
        for (const frame of friendshipRecognition.run(friendshipRecognition.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(friendshipRecognition.pseudocode!.length);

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
        for (const frame of friendshipRecognition.run(friendshipRecognition.defaultInput)) {
            referenced.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < friendshipRecognition.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("matches an independent common-neighbor oracle", () => {
        const cases = [
            {
                vertices: ["0", "1", "2", "3", "4"],
                edges: [
                    ["0", "1"],
                    ["1", "2"],
                    ["2", "0"],
                    ["0", "3"],
                    ["3", "4"],
                    ["4", "0"],
                ] as Array<[string, string]>,
            },
            {
                vertices: ["a", "b", "c"],
                edges: [
                    ["a", "b"],
                    ["b", "c"],
                    ["c", "a"],
                ] as Array<[string, string]>,
            },
            {
                vertices: ["1", "2", "3", "4"],
                edges: [
                    ["1", "2"],
                    ["2", "3"],
                    ["3", "4"],
                    ["4", "1"],
                ] as Array<[string, string]>,
            },
            {
                vertices: ["p", "q", "r", "s"],
                edges: [
                    ["p", "q"],
                    ["p", "r"],
                    ["p", "s"],
                    ["q", "r"],
                    ["q", "s"],
                    ["r", "s"],
                ] as Array<[string, string]>,
            },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const final = frames[frames.length - 1];
            expect(final.meta.accepted).toBe(referenceAccepted(input.vertices, input.edges));
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect(friendshipRecognition.defaultInput))).toBe(
            JSON.stringify(collect(friendshipRecognition.defaultInput)),
        );
    });
});
