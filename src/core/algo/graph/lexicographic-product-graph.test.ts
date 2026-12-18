import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import lexicographicProduct from "./lexicographic-product-graph";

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
    return [...lexicographicProduct.run(input)];
}

describe("LexicographicProductOfGraphs", () => {
    it("emits well-formed graph frames and terminates", () => {
        let index = 0;
        for (const frame of lexicographicProduct.run(lexicographicProduct.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lexicographicProduct.pseudocode!.length);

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
        for (const frame of lexicographicProduct.run(lexicographicProduct.defaultInput)) {
            referenced.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < lexicographicProduct.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("builds exactly the edges required by the definition (independent oracle)", () => {
        const input = {
            left: ["1", "2", "3"],
            leftEdges: [
                ["1", "2"],
                ["2", "3"],
            ] as Array<[string, string]>,
            right: ["a", "b", "c"],
            rightEdges: [
                ["a", "b"],
                ["b", "c"],
            ] as Array<[string, string]>,
        };
        const frames = collect(input);
        const final = frames[frames.length - 1];
        expect(final.meta.productVertices).toBe(9);

        const expected = new Set<string>();
        for (const g1 of input.left) {
            for (const h1 of input.right) {
                for (const g2 of input.left) {
                    for (const h2 of input.right) {
                        const a = `product-${g1}-${h1}`;
                        const b = `product-${g2}-${h2}`;
                        if (a >= b) continue;
                        const leftEdge = input.leftEdges.some(
                            ([x, y]) => (x === g1 && y === g2) || (x === g2 && y === g1),
                        );
                        const rightEdge = input.rightEdges.some(
                            ([x, y]) => (x === h1 && y === h2) || (x === h2 && y === h1),
                        );
                        const adjacent = g1 !== g2 ? leftEdge : rightEdge;
                        if (adjacent) expected.add(`${a}|${b}`);
                    }
                }
            }
        }

        const actual = new Set(
            final.edges
                .filter((edge) => edge.id.startsWith("product-edge-"))
                .map((edge) => [edge.sourceId, edge.targetId].sort().join("|")),
        );
        expect(actual).toEqual(expected);
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect(lexicographicProduct.defaultInput))).toBe(
            JSON.stringify(collect(lexicographicProduct.defaultInput)),
        );
    });
});
