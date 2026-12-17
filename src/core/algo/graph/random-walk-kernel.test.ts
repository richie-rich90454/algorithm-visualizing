import { describe, expect, it } from "vitest";
import mod from "./random-walk-kernel";

const collect = (input: unknown) => [...mod.run(input)];

const adjacency = (graph: Record<string, string[]>): { labels: string[]; matrix: number[][] } => {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const matrix = labels.map(() => new Array<number>(labels.length).fill(0));
    for (const [source, targets] of Object.entries(graph)) {
        for (const target of targets) {
            const i = index.get(source)!;
            const j = index.get(target)!;
            matrix[i]![j] = 1;
            matrix[j]![i] = 1;
        }
    }
    return { labels, matrix };
};

describe("Random Walk Graph Kernel", () => {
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

    it("matches a truncated Neumann series (independent oracle)", () => {
        const input = mod.defaultInput as {
            graphA: Record<string, string[]>;
            graphB: Record<string, string[]>;
            lambda: number;
        };
        const A = adjacency(input.graphA);
        const B = adjacency(input.graphB);
        const size = A.labels.length * B.labels.length;
        const W = Array.from({ length: size }, () => new Array<number>(size).fill(0));
        for (let i = 0; i < A.labels.length; i += 1) {
            for (let p = 0; p < B.labels.length; p += 1) {
                const u = i * B.labels.length + p;
                for (let j = 0; j < A.labels.length; j += 1) {
                    for (let q = 0; q < B.labels.length; q += 1) {
                        const v = j * B.labels.length + q;
                        W[u]![v] = A.matrix[i]![j]! * B.matrix[p]![q]!;
                    }
                }
            }
        }
        let vector = new Array<number>(size).fill(1);
        let series = size;
        let weight = 1;
        for (let k = 1; k < 200; k += 1) {
            weight *= input.lambda;
            vector = W.map((row) => row.reduce((sum, value, j) => sum + value * vector[j]!, 0));
            const term = weight * vector.reduce((sum, value) => sum + value, 0);
            series += term;
            if (Math.abs(term) < 1e-12) break;
        }

        const frames = collect(mod.defaultInput);
        const kernel = frames[frames.length - 1]!.meta.kernel as number;
        expect(Math.abs(kernel - series)).toBeLessThan(1e-6);
    });

    it("is symmetric in its two graph arguments", () => {
        const input = mod.defaultInput as {
            graphA: Record<string, string[]>;
            graphB: Record<string, string[]>;
            lambda: number;
        };
        const forward = collect(input);
        const backward = collect({
            graphA: input.graphB,
            graphB: input.graphA,
            lambda: input.lambda,
        });
        const k1 = forward[forward.length - 1]!.meta.kernel as number;
        const k2 = backward[backward.length - 1]!.meta.kernel as number;
        expect(Math.abs(k1 - k2)).toBeLessThan(1e-6);
    });
});
