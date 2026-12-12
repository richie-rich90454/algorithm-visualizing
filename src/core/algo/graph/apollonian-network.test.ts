import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./apollonian-network";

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
        for (const [name, value] of Object.entries(frame.meta)) {
            expect(value).not.toBeUndefined();
            expect(name.length).toBeGreaterThan(0);
        }
    });
}

describe("Apollonian Network", () => {
    it("matches the closed-form vertex, edge, and face counts", () => {
        for (let steps = 0; steps <= 6; steps += 1) {
            const frames = [...mod.run({ steps })];
            checkFrames(frames);
            const final = frames.at(-1)!;
            const vertices = 3 + steps;
            const edges = 3 + 3 * steps;
            const faces = 1 + 2 * steps;
            expect(final.meta["vertices"]).toBe(vertices);
            expect(final.meta["edges"]).toBe(edges);
            expect(final.meta["faces"]).toBe(faces);
            // Euler with the outer face, and maximal planarity.
            expect(vertices - edges + (faces + 1)).toBe(2);
            expect(edges).toBe(3 * vertices - 6);
        }
    });

    it("keeps every frame simple and consistent with its metadata", () => {
        const frames = [...mod.run({ steps: 5 })];
        for (const frame of frames) {
            const ids = frame.entities.map((entity) => entity.id).sort();
            expect(new Set(ids).size).toBe(ids.length);
            expect(frame.entities.length).toBe(Number(frame.meta["vertices"]));
            expect(frame.edges.length).toBe(Number(frame.meta["edges"]));
            expect(frame.edges.every((edge) => edge.directed === false)).toBe(true);
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // Drain the generator.
        }
        expect(generator.next().done).toBe(true);
    });
});
