import { describe, expect, it } from "vitest";
import mod from "./pagerank-power-iteration";

describe("PageRank (Power Iteration)", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches an independent rank computation", () => {
        const graph: Record<string, string[]> = {
            A: ["B", "C"],
            B: ["A"],
            C: ["A"],
            D: ["A"],
        };
        const damping = 0.85;
        const iterations = 5;
        const frames = [...mod.run({ graph, damping, iterations })];
        const ranksFrame = frames.filter((frame) => frame.meta["ranks"] !== undefined).at(-1);
        const reported = Object.fromEntries(
            ((ranksFrame?.meta["ranks"] as string[]) ?? []).map((entry) => {
                const [vertex, value] = entry.split(":");
                return [vertex, Number(value)];
            }),
        );
        const labels = ["A", "B", "C", "D"];
        let rank: Record<string, number> = Object.fromEntries(
            labels.map((label) => [label, 1 / labels.length]),
        );
        for (let round = 0; round < iterations; round += 1) {
            const next: Record<string, number> = Object.fromEntries(
                labels.map((label) => [label, (1 - damping) / labels.length]),
            );
            for (const from of labels) {
                const out = graph[from] ?? [];
                for (const to of out) {
                    next[to] =
                        (next[to] as number) + (damping * (rank[from] as number)) / out.length;
                }
            }
            rank = next;
        }
        for (const label of labels) {
            expect(reported[label]).toBe(Number((rank[label] as number).toFixed(3)));
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
