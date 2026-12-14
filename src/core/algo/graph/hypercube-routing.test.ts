import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import hypercubeRouting from "./hypercube-routing";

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

function hamming(a: string, b: string): number {
    let distance = 0;
    for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== b[i]) distance += 1;
    }
    return distance;
}

function collect(input: unknown): VisualFrame[] {
    return [...hypercubeRouting.run(input)];
}

describe("HypercubeRouting", () => {
    it("emits well-formed graph frames and terminates", () => {
        let index = 0;
        for (const frame of hypercubeRouting.run(hypercubeRouting.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(hypercubeRouting.pseudocode!.length);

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
        for (const frame of hypercubeRouting.run(hypercubeRouting.defaultInput)) {
            referenced.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < hypercubeRouting.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("routes along a shortest hypercube path (independent oracle)", () => {
        const cases = [
            { dimension: 3, source: "000", target: "101" },
            { dimension: 4, source: "0110", target: "1001" },
            { dimension: 2, source: "11", target: "00" },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const final = frames[frames.length - 1];
            const path = final.meta.path as string[];
            expect(path[0]).toBe(input.source);
            expect(path[path.length - 1]).toBe(input.target);
            for (let i = 1; i < path.length; i += 1) {
                expect(hamming(path[i - 1], path[i])).toBe(1);
            }
            expect(path.length - 1).toBe(hamming(input.source, input.target));
        }
    });

    it("is deterministic across repeated runs", () => {
        const first = collect(hypercubeRouting.defaultInput);
        const second = collect(hypercubeRouting.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
