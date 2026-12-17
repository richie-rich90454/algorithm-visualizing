import { describe, expect, it } from "vitest";
import mod from "./odd-coloring";

const collect = (input: unknown) => [...mod.run(input)];

describe("Odd Coloring", () => {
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
        expect(frames.length).toBeLessThan(5000);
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

    it("returns a proper odd coloring (independent oracle)", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        expect(last.meta.found).toBe(true);
        const colors = last.meta.colors as number[];
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
        expect(colors.length).toBe(labels.length);
        expect(colors.every((color) => color >= 0)).toBe(true);

        for (let i = 0; i < labels.length; i += 1) {
            for (const neighbor of graph[labels[i]!] ?? []) {
                const j = labels.indexOf(neighbor);
                expect(colors[i]).not.toBe(colors[j]);
            }
        }

        for (let i = 0; i < labels.length; i += 1) {
            const counts = new Map<number, number>();
            for (const neighbor of graph[labels[i]!] ?? []) {
                const color = colors[labels.indexOf(neighbor)]!;
                counts.set(color, (counts.get(color) ?? 0) + 1);
            }
            if ((graph[labels[i]!] ?? []).length > 0) {
                expect([...counts.values()].some((count) => count % 2 === 1)).toBe(true);
            }
        }
    });

    it("reports failure when two colors cannot color an odd cycle", () => {
        const frames = collect({ ...(mod.defaultInput as object), colors: 2 });
        const last = frames[frames.length - 1]!;
        expect(last.meta.found).toBe(false);
    });

    it("exposes the search status in the final frame", () => {
        const last = collect(mod.defaultInput).at(-1)!;
        expect(last.meta.exhausted).toBe(false);
        expect(last.meta.found).toBe(true);
    });
});
