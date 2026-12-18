import { describe, expect, it } from "vitest";
import mod from "./snowball-sampling";

const collect = (input: unknown) => [...mod.run(input)];

describe("Snowball Sampling", () => {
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

    it("references every pseudocode line at least once", () => {
        const frames = collect(mod.defaultInput);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates after a bounded number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        expect(frames.length).toBeLessThan(300);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });

    it("stays connected, bounded, and within the wave radius (independent oracle)", () => {
        const input = mod.defaultInput as {
            graph: Record<string, string[]>;
            start: string;
            waveSize: number;
            waves: number;
        };
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const sampled = last.meta.sampled as string[];
        const set = new Set(sampled);

        expect(set.has(input.start)).toBe(true);
        expect(sampled.length).toBeLessThanOrEqual(1 + input.waveSize * input.waves);
        expect(new Set(sampled).size).toBe(sampled.length);

        for (const vertex of sampled) {
            if (vertex === input.start) continue;
            expect((input.graph[vertex] ?? []).some((neighbor) => set.has(neighbor))).toBe(true);
        }

        const distance = new Map<string, number>([[input.start, 0]]);
        const queue = [input.start];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of input.graph[current] ?? []) {
                if (!distance.has(next)) {
                    distance.set(next, (distance.get(current) ?? 0) + 1);
                    queue.push(next);
                }
            }
        }
        for (const vertex of sampled) {
            expect(distance.get(vertex) ?? Infinity).toBeLessThanOrEqual(input.waves);
        }
    });
});
