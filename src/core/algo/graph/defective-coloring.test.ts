import { describe, expect, it } from "vitest";
import mod from "./defective-coloring";

const collect = (input: unknown) => [...mod.run(input)];

describe("Defective Coloring", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            for (const entity of frame.entities) {
                expect(typeof entity.id).toBe("string");
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata).toBe("object");
            }
        });
    });

    it("terminates after a bounded number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        expect(frames.length).toBeLessThan(500);
    });

    it("references every pseudocode line at least once", () => {
        const frames = collect(mod.defaultInput);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });

    it("respects the defect bound (independent oracle)", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const assignment = last.meta.assignment as number[];
        const defect = last.meta.defect as number;
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
        expect(assignment.length).toBe(labels.length);
        expect(assignment.every((color) => color >= 0)).toBe(true);
        const colorCount = Math.max(...assignment) + 1;
        for (let color = 0; color < colorCount; color += 1) {
            const members = new Set(labels.filter((_, index) => assignment[index] === color));
            for (const vertex of members) {
                const sameColorNeighbors = (graph[vertex] ?? []).filter((neighbor) =>
                    members.has(neighbor),
                );
                expect(sameColorNeighbors.length).toBeLessThanOrEqual(defect);
            }
        }
    });
});
