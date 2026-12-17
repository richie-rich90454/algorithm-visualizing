import { describe, expect, it } from "vitest";
import mod from "./webgraph-compression";

const collect = (input: unknown) => [...mod.run(input)];

const sortedNeighbors = (graph: Record<string, string[]>): Map<string, number[]> => {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const result = new Map<string, number[]>();
    for (const label of labels) {
        result.set(
            label,
            [...new Set(graph[label] ?? [])].map((n) => index.get(n)!).sort((a, b) => a - b),
        );
    }
    return result;
};

describe("WebGraph Compression", () => {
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

    it("round-trips the token stream to the sorted adjacency lists (independent oracle)", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const expected = sortedNeighbors(graph);
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const tokens = last.meta.tokens as string[];
        expect(tokens.length).toBe(last.meta.compressedSize);

        const streams = new Map<string, string[]>();
        for (const entry of tokens) {
            const [vertex, token] = entry.split("|") as [string, string];
            streams.set(vertex, [...(streams.get(vertex) ?? []), token]);
        }

        expect([...streams.keys()].sort()).toEqual([...expected.keys()].sort());
        for (const [vertex, stream] of streams) {
            const decoded: number[] = [];
            let previous = -1;
            for (const token of stream) {
                const parts = token.split(":");
                if (parts[0] === "copy") {
                    const reference = parts[1] as string;
                    const start = Number(parts[2]);
                    const length = Number(parts[3]);
                    const refList = expected.get(reference)!;
                    const slice = refList.slice(start, start + length);
                    expect(slice.length).toBe(length);
                    decoded.push(...slice);
                    previous = slice[slice.length - 1]!;
                } else {
                    const gap = Number(parts[1]);
                    expect(gap).toBeGreaterThanOrEqual(0);
                    const value = previous + gap;
                    decoded.push(value);
                    previous = value;
                }
            }
            expect(decoded).toEqual(expected.get(vertex));
        }
    });
});
