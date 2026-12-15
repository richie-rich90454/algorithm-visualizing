/**
 * resnik-semantic-similarity.test.ts - Independent ancestor-walk oracle, plus
 * frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./resnik-semantic-similarity";

interface Node {
    name: string;
    parent: string | null;
    count: number;
}

interface Task {
    nodes: Node[];
    pairs: Array<[string, string]>;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent specification: walk parents, recompute IC, take the max. */
function oracle(task: Task): number[] {
    const parent = new Map(task.nodes.map((node) => [node.name, node.parent]));
    const count = new Map(task.nodes.map((node) => [node.name, node.count]));
    const root = task.nodes.find((node) => node.parent === null) ?? task.nodes[0]!;
    const ic = (name: string): number => -Math.log((count.get(name) ?? 1) / root.count);
    const ancestors = (name: string): string[] => {
        const chain: string[] = [];
        let current: string | null = name;
        while (current && !chain.includes(current)) {
            chain.push(current);
            current = parent.get(current) ?? null;
        }
        return chain;
    };
    return task.pairs.map(([a, b]) => {
        const setB = new Set(ancestors(b));
        const shared = ancestors(a).filter((name) => setB.has(name));
        return shared.reduce((best, name) => Math.max(best, ic(name)), Number.NEGATIVE_INFINITY);
    });
}

function checkFrames(frames: VisualFrame[], task: Task): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(task.nodes.length * task.pairs.length);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.meta["rows"]).toBe(task.nodes.length);
        expect(frame.meta["cols"]).toBe(task.pairs.length);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Resnik Semantic Similarity", () => {
    const input = mod.defaultInput as Task;

    it("matches the independent ancestor-walk oracle", () => {
        const frames = collect();
        checkFrames(frames, input);
        const expected = oracle(input);
        const actual = frames.at(-1)!.meta["similarities"] as number[];
        expected.forEach((value, index) => expect(Math.abs((actual[index] as number) - value)).toBeLessThan(1e-3));
    });

    it("reports the best ancestor as one that is shared", () => {
        const last = collect().at(-1)!;
        const best = last.meta["best"] as string;
        const common = last.meta["common"] as string[];
        expect(common).toContain(best);
    });

    it("gives a concept maximal similarity with itself", () => {
        const task: Task = { nodes: input.nodes, pairs: [["dog", "dog"]] };
        const last = collect(task).at(-1)!;
        const ic = last.meta["ic"] as Record<string, number>;
        expect(Math.abs((last.meta["similarities"] as number[])[0]! - ic["dog"]!)).toBeLessThan(1e-3);
    });

    it("ranks a closer pair above a more distant one", () => {
        const similarities = collect().at(-1)!.meta["similarities"] as number[];
        expect(similarities[0]).toBeGreaterThan(similarities[1]!);
        expect(similarities[1]).toBeGreaterThanOrEqual(similarities[2]!);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
