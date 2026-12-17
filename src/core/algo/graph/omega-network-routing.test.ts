import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import omegaRouting from "./omega-network-routing";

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
    return [...omegaRouting.run(input)];
}

function reference(permutation: number[]): { blocked: boolean[]; conflicts: number } {
    const size = permutation.length;
    const stages = Math.round(Math.log2(size));
    const shuffle = (wire: number): number => (wire === size - 1 ? wire : (2 * wire) % (size - 1));
    const used = new Set<string>();
    const blocked: boolean[] = [];
    let conflicts = 0;
    for (let source = 0; source < size; source += 1) {
        const destination = permutation[source];
        let wire = source;
        let sourceConflicts = 0;
        for (let stage = 0; stage < stages; stage += 1) {
            const index = Math.floor(wire / 2);
            const port = (destination >> (stages - 1 - stage)) & 1;
            const resource = `${stage}-${index}-${port}`;
            if (used.has(resource)) {
                sourceConflicts += 1;
                conflicts += 1;
            }
            used.add(resource);
            wire = stage + 1 < stages ? shuffle(2 * index + port) : 2 * index + port;
        }
        expect(wire).toBe(destination);
        blocked.push(sourceConflicts > 0);
    }
    return { blocked, conflicts };
}

describe("OmegaNetworkRouting", () => {
    it("emits well-formed graph frames and terminates", () => {
        let index = 0;
        for (const frame of omegaRouting.run(omegaRouting.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(omegaRouting.pseudocode!.length);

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
        for (const frame of omegaRouting.run(omegaRouting.defaultInput)) {
            referenced.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < omegaRouting.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("matches an independent blocking simulation", () => {
        const cases = [
            { ports: 4, permutation: [3, 0, 2, 1] },
            { ports: 4, permutation: [1, 0, 3, 2] },
            { ports: 8, permutation: [7, 0, 5, 2, 3, 4, 1, 6] },
            { ports: 2, permutation: [1, 0] },
        ];
        for (const input of cases) {
            const { blocked, conflicts } = reference(input.permutation);
            const frames = collect(input);
            const final = frames[frames.length - 1];
            const results = final.meta.results as Array<[number, number, number]>;
            expect(results.map(([, , flag]) => flag === 1)).toEqual(blocked);
            expect(final.meta.conflicts).toBe(conflicts);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect(omegaRouting.defaultInput))).toBe(
            JSON.stringify(collect(omegaRouting.defaultInput)),
        );
    });
});
