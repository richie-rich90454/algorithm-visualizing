import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./duplication-divergence-model";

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

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        const edgeIds = new Set<string>();
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
            expect(edge.sourceId).not.toBe(edge.targetId);
            expect(edgeIds.has(edge.id)).toBe(false);
            edgeIds.add(edge.id);
        }
    });
}

const edgeSetOf = (frame: VisualFrame): Set<string> => {
    const out = new Set<string>();
    for (const edge of frame.edges) {
        const a = edge.sourceId.replace("node-", "");
        const b = edge.targetId.replace("node-", "");
        out.add(a < b ? `${a}-${b}` : `${b}-${a}`);
    }
    return out;
};

describe("Duplication-Divergence Model", () => {
    it("adds exactly one vertex per step and stays simple", () => {
        const frames = [...mod.run({ steps: 6, seed: 7, divergence: 0.35, mutation: 0.2 })];
        checkFrames(frames);
        const final = frames.at(-1)!;
        expect(final.meta["vertices"]).toBe(3 + 6);
        expect(final.entities.length).toBe(3 + 6);
        expect(new Set(final.edges.map((edge) => edge.id)).size).toBe(final.edges.length);
        expect(final.edges.every((edge) => edge.sourceId !== edge.targetId)).toBe(true);
    });

    it("gives the copy exactly the original neighborhood at the duplication frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (let i = 1; i < frames.length; i += 1) {
            const frame = frames[i]!;
            if (frame.codeLineNumber !== 2) {
                continue;
            }
            const before = frames[i - 1]!;
            const u = String(frame.meta["duplicateOf"]);
            const previousEdges = edgeSetOf(before);
            const expected = [...previousEdges]
                .filter((pair) => pair.split("-").includes(u))
                .map((pair) => {
                    const [a, b] = pair.split("-") as [string, string];
                    return a === u ? b : a;
                })
                .sort();
            expect(String(frame.meta["copiedNeighbors"]).split(",").filter(Boolean).sort()).toEqual(
                expected,
            );
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // Drain the generator.
        }
        expect(generator.next().done).toBe(true);
    });
});
