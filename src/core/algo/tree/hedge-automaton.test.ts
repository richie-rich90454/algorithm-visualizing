/**
 * hedge-automaton.test.ts - Independent regex oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hedge-automaton";

interface Node {
    id: string;
    label: string;
    children?: Node[];
}

interface Auto {
    start: number;
    accept: number[];
    transitions: Array<{ from: number; on: number; to: number }>;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Run an NFA directly; used only to state the test's own languages. */
function runNfa(auto: Auto, word: number[]): number[] {
    let current = new Set([auto.start]);
    for (const symbol of word) {
        const next = new Set<number>();
        for (const state of current) {
            for (const t of auto.transitions) {
                if (t.from === state && t.on === symbol) next.add(t.to);
            }
        }
        current = next;
    }
    return [...current].filter((s) => auto.accept.includes(s));
}

/**
 * Independent oracle stated as explicit predicates over child-state words,
 * not by reusing the module's bottom-up state computation.
 */
function oracle(node: Node, language: (label: string, word: number[]) => number[]): number[] {
    const childStates = (node.children ?? []).map((child) => oracle(child, language));
    const words = childStates.reduce<number[][]>(
        (acc, set) => acc.flatMap((prefix) => set.map((state) => [...prefix, state])),
        [[]],
    );
    const result = new Set<number>();
    for (const word of words) {
        for (const state of language(node.label, word)) result.add(state);
    }
    return [...result];
}

describe("HedgeAutomatonMembership", () => {
    it("agrees with an independent predicate oracle on the default hedge", () => {
        const language = (label: string, word: number[]): number[] => {
            if (label === "b") return word.length === 0 ? [0] : [];
            if (label === "c") return word.length === 0 ? [1] : [];
            // a accepts 0 1* and produces state 1
            if (word[0] !== 0) return [];
            return word.slice(1).every((s) => s === 1) ? [1] : [];
        };
        const tree = (mod.defaultInput as { tree: Node }).tree;
        const accepted = oracle(tree, language).includes(1);
        const frames = collect(mod.defaultInput);
        expect(frames.at(-1)?.meta["accepted"]).toBe(accepted);
        expect(accepted).toBe(true);
    });

    it("agrees with the oracle on a custom automaton, both accepted and rejected", () => {
        const automata: Record<string, Auto> = {
            x: {
                start: 0,
                accept: [1],
                transitions: [
                    { from: 0, on: 0, to: 0 },
                    { from: 0, on: 1, to: 0 },
                    { from: 0, on: 2, to: 1 },
                ],
            },
            y: { start: 0, accept: [0], transitions: [] },
            z: { start: 2, accept: [2], transitions: [] },
        };
        const language = (label: string, word: number[]): number[] => {
            if (label === "y") return word.length === 0 ? [0] : [];
            if (label === "z") return word.length === 0 ? [2] : [];
            // x accepts any word over {0,1} that ends in 2 and produces state 1
            if (word.length === 0 || word[word.length - 1] !== 2) return [];
            return word.slice(0, -1).every((s) => s === 0 || s === 1) ? [1] : [];
        };

        const acceptedTree: Node = {
            id: "x1",
            label: "x",
            children: [
                { id: "y1", label: "y" },
                { id: "z1", label: "z" },
            ],
        };
        const rejectedTree: Node = {
            id: "x2",
            label: "x",
            children: [
                { id: "y2", label: "y" },
                { id: "y3", label: "y" },
            ],
        };

        for (const tree of [acceptedTree, rejectedTree]) {
            const expected = oracle(tree, language).includes(1);
            const frames = collect({ tree, automata, finalStates: [1] });
            expect(frames.at(-1)?.meta["accepted"]).toBe(expected);
        }
        expect(oracle(acceptedTree, language).includes(1)).toBe(true);
        expect(oracle(rejectedTree, language).includes(1)).toBe(false);
        // The supplied NFA and the predicate agree on these words.
        expect(runNfa(automata["x"]!, [0, 2])).toEqual([1]);
        expect(runNfa(automata["x"]!, [0, 0])).toEqual([]);
    });

    it("keeps per-node states separate when sibling labels repeat", () => {
        const automata: Record<string, Auto> = {
            b: { start: 0, accept: [0], transitions: [] },
        };
        const tree: Node = {
            id: "root",
            label: "b",
            children: [
                { id: "leaf1", label: "b" },
                { id: "inner", label: "b", children: [{ id: "leaf2", label: "b" }] },
            ],
        };
        const last = collect({ tree, automata, finalStates: [0] }).at(-1)!;
        const state = (id: string): unknown =>
            last.entities.find((entity) => entity.id === `node-${id}`)?.state;
        expect(state("leaf1")).toBe("sorted");
        expect(state("inner")).toBe("error");
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
