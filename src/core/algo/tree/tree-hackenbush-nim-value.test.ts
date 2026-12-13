/**
 * tree-hackenbush-nim-value.test.ts - Independent brute-force Sprague-Grundy
 * oracle, known game families, frame shape, pseudocode coverage, termination,
 * and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-hackenbush-nim-value";
import type { VisualFrame } from "@/types";

const PARENT: Record<string, string | null> = { B: "A", C: "A", D: "B", E: "B", F: "C" };
const IDS = ["A", "B", "C", "D", "E", "F"];

function build(parentMap: Record<string, string | null>, ids: string[]) {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    const root = ids.find((id) => !parentMap[id] || !ids.includes(parentMap[id]!))!;
    for (const id of ids) {
        const parent = parentMap[id];
        if (parent && ids.includes(parent)) children.get(parent)!.push(id);
    }
    const descendants = new Map<string, string[]>();
    const collect = (vertex: string): string[] => {
        const result: string[] = [];
        for (const child of children.get(vertex) ?? []) result.push(child, ...collect(child));
        descendants.set(vertex, result);
        return result;
    };
    collect(root);
    return { root, descendants };
}

function mex(values: number[]): number {
    const seen = new Set(values);
    let value = 0;
    while (seen.has(value)) value += 1;
    return value;
}

/** Independent oracle: exhaustive game-tree search with no memoization. */
function brute(
    parentMap: Record<string, string | null>,
    ids: string[],
    state: Set<string>,
    root: string,
    descendants: Map<string, string[]>,
): number {
    if (state.size <= 1) return 0;
    const options: number[] = [];
    for (const vertex of [...state].sort()) {
        if (vertex === root) continue;
        const next = new Set(state);
        next.delete(vertex);
        for (const id of descendants.get(vertex) ?? []) next.delete(id);
        options.push(brute(parentMap, ids, next, root, descendants));
    }
    return mex(options);
}

function valueOf(input: unknown): number {
    const frames = collect(input);
    return frames.at(-1)!.meta["value"] as number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Green Hackenbush on a Tree", () => {
    it("matches an independent exhaustive game-tree search", () => {
        const { root, descendants } = build(PARENT, IDS);
        const expected = brute(PARENT, IDS, new Set(IDS), root, descendants);
        expect(valueOf(mod.defaultInput)).toBe(expected);
    });

    it("agrees with the known values of a path, a star, and two legs", () => {
        expect(valueOf({ parentMap: { B: "A", C: "B", D: "C" }, ids: ["A", "B", "C", "D"] })).toBe(3);
        expect(valueOf({ parentMap: { B: "A", C: "A", D: "A" }, ids: ["A", "B", "C", "D"] })).toBe(1);
        expect(valueOf({ parentMap: { B: "A", C: "B", D: "A" }, ids: ["A", "B", "C", "D"] })).toBe(2 ^ 1);
        expect(valueOf({ parentMap: { B: "A", C: "A" }, ids: ["A", "B", "C"] })).toBe(0);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) expect(entity.type).toBe("node");
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
