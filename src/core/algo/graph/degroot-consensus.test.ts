import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import degroot from "./degroot-consensus";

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

type Input = { graph: Record<string, string[]>; opinions?: Record<string, number> };

/** Independent oracle: build the averaging matrix and iterate it directly. */
function referenceConsensus(input: Input): { opinions: number[]; labels: string[] } {
    const labels = [
        ...new Set([...Object.keys(input.graph), ...Object.values(input.graph).flat()]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((v, i) => [v, i]));
    const adj = Array.from({ length: n }, () => new Set<number>());
    for (const [from, targets] of Object.entries(input.graph)) {
        for (const to of targets) {
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            if (i !== j) {
                adj[i]!.add(j);
                adj[j]!.add(i);
            }
        }
    }
    let x = labels.map((label, i) => input.opinions?.[label] ?? i + 1);
    for (let round = 0; round < 500; round += 1) {
        x = labels.map((_, i) => {
            const members = [i, ...adj[i]!];
            return members.reduce((sum, j) => sum + (x[j] as number), 0) / members.length;
        });
    }
    return { opinions: x, labels };
}

function collect(input: unknown): VisualFrame[] {
    return [...degroot.run(input)];
}

describe("DeGroot Consensus", () => {
    it("matches an independent matrix iteration", () => {
        const input = degroot.defaultInput as Input;
        const expected = referenceConsensus(input);
        const frames = collect(degroot.defaultInput);
        const last = frames[frames.length - 1];
        const actual = last?.meta.opinions as Record<string, number>;
        expected.labels.forEach((label, i) => {
            expect(actual[label] as number).toBeCloseTo(expected.opinions[i] as number, 6);
        });
    });

    it("settles at the degree-plus-one weighted average", () => {
        const input = degroot.defaultInput as Input;
        const labels = [
            ...new Set([...Object.keys(input.graph), ...Object.values(input.graph).flat()]),
        ].sort();
        const degree = new Map(
            labels.map((label) => [label, new Set(input.graph[label] ?? []).size]),
        );
        let weighted = 0;
        let total = 0;
        labels.forEach((label, i) => {
            const w = (degree.get(label) as number) + 1;
            weighted += w * (input.opinions?.[label] ?? i + 1);
            total += w;
        });
        const frames = collect(degroot.defaultInput);
        const last = frames[frames.length - 1];
        expect((last?.meta.consensus as number[])[0]).toBeCloseTo(weighted / total, 5);
    });

    it("conserves the weighted sum and stays inside the initial range on every frame", () => {
        const input = degroot.defaultInput as Input;
        const labels = [
            ...new Set([...Object.keys(input.graph), ...Object.values(input.graph).flat()]),
        ].sort();
        const weight = new Map(
            labels.map((label) => [label, new Set(input.graph[label] ?? []).size + 1]),
        );
        const initial = labels.map((label, i) => input.opinions?.[label] ?? i + 1);
        const weighted = labels.reduce(
            (sum, label, i) => sum + (weight.get(label) as number) * (initial[i] as number),
            0,
        );
        const low = Math.min(...initial);
        const high = Math.max(...initial);

        for (const frame of collect(degroot.defaultInput)) {
            const opinions = frame.meta.opinions as Record<string, number>;
            const sum = labels.reduce(
                (s, label) => s + (weight.get(label) as number) * (opinions[label] as number),
                0,
            );
            expect(sum).toBeCloseTo(weighted, 9);
            for (const value of Object.values(opinions)) {
                expect(value).toBeGreaterThanOrEqual(low - 1e-12);
                expect(value).toBeLessThanOrEqual(high + 1e-12);
            }
        }
    });

    it("converges on paths and stars too", () => {
        const inputs: Input[] = [
            {
                graph: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
                opinions: { A: 0, B: 10, C: 0, D: 10 },
            },
            {
                graph: { H: ["A", "B", "C"], A: ["H"], B: ["H"], C: ["H"] },
                opinions: { H: 5, A: 1, B: 2, C: 3 },
            },
        ];
        for (const input of inputs) {
            const expected = referenceConsensus(input);
            const frames = collect(input);
            const last = frames[frames.length - 1];
            const actual = last?.meta.opinions as Record<string, number>;
            expected.labels.forEach((label, i) => {
                expect(actual[label] as number).toBeCloseTo(expected.opinions[i] as number, 6);
            });
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(degroot.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(degroot.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(degroot.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(degroot.defaultInput).length;
        expect(count).toBeLessThan(1000);
        expect(JSON.stringify(collect(degroot.defaultInput))).toBe(
            JSON.stringify(collect(degroot.defaultInput)),
        );
    });
});
