/**
 * synchronizing-automaton-word.test.ts - Independent subset-BFS length oracle,
 * pair-automaton synchronizability oracle, frame shape, pseudocode coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./synchronizing-automaton-word";
import type { VisualFrame } from "@/types";

interface AutomatonInput {
    states?: string[];
    alphabet?: string[];
    transitions?: Record<string, Record<string, string>>;
}

function setup(input: AutomatonInput) {
    const raw = input.transitions ?? {};
    const states = [
        ...new Set([
            ...(input.states ?? []),
            ...Object.keys(raw),
            ...Object.values(raw).flatMap((row) => Object.values(row)),
        ]),
    ].sort();
    const alphabet = [...new Set(input.alphabet ?? [])].sort();
    const delta = (state: string, letter: string): string => raw[state]?.[letter] ?? state;
    return { states, alphabet, delta };
}

/** Independent BFS over subsets, returning the shortest word length. */
function shortestLength(input: AutomatonInput): number {
    const { states, alphabet, delta } = setup(input);
    const start = [...states].sort().join(",");
    const seen = new Map<string, number>([[start, 0]]);
    const queue = [start];
    while (queue.length > 0) {
        const key = queue.shift() as string;
        const subset = key.split(",");
        if (subset.length === 1) return seen.get(key) as number;
        for (const letter of alphabet) {
            const image = [...new Set(subset.map((s) => delta(s, letter)))].sort().join(",");
            if (!seen.has(image)) {
                seen.set(image, (seen.get(key) as number) + 1);
                queue.push(image);
            }
        }
    }
    return -1;
}

/** Independent pair automaton: every pair must be mergeable. */
function pairSynchronizable(input: AutomatonInput): boolean {
    const { states, alphabet, delta } = setup(input);
    for (let i = 0; i < states.length; i += 1) {
        for (let j = i + 1; j < states.length; j += 1) {
            const start = [states[i] as string, states[j] as string].sort().join(",");
            const seen = new Set([start]);
            const queue = [start];
            let merged = false;
            while (queue.length > 0 && !merged) {
                const key = queue.shift() as string;
                const [p, q] = key.split(",") as [string, string];
                for (const letter of alphabet) {
                    const np = delta(p, letter);
                    const nq = delta(q, letter);
                    if (np === nq) {
                        merged = true;
                        break;
                    }
                    const next = [np, nq].sort().join(",");
                    if (!seen.has(next)) {
                        seen.add(next);
                        queue.push(next);
                    }
                }
            }
            if (!merged) return false;
        }
    }
    return true;
}

function applyWord(input: AutomatonInput, word: string): string[] {
    const { states, delta } = setup(input);
    return [
        ...new Set(states.map((state) => [...word].reduce((s, letter) => delta(s, letter), state))),
    ].sort();
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Synchronizing Automaton Word", () => {
    it("finds a shortest synchronizing word on the Černý automaton", () => {
        const input = mod.defaultInput as AutomatonInput;
        const frames = collect(input);
        checkFrames(frames);
        const last = frames.at(-1) as VisualFrame;
        const word = last.meta["word"] as string;
        expect(last.meta["synchronizing"]).toBe(true);
        expect(word.length).toBe(shortestLength(input));
        expect(applyWord(input, word).length).toBe(1);
        expect(pairSynchronizable(input)).toBe(true);
    });

    it("agrees with the pair automaton on a non-synchronizing automaton", () => {
        const input: AutomatonInput = {
            states: ["p", "q", "r"],
            alphabet: ["a", "b"],
            transitions: {
                p: { a: "p", b: "q" },
                q: { a: "q", b: "p" },
                r: { a: "r", b: "r" },
            },
        };
        const frames = collect(input);
        checkFrames(frames);
        const last = frames.at(-1) as VisualFrame;
        expect(last.meta["synchronizing"]).toBe(false);
        expect(pairSynchronizable(input)).toBe(false);
        expect(shortestLength(input)).toBe(-1);
    });

    it("matches the oracle on a second synchronizing automaton", () => {
        const input: AutomatonInput = {
            states: ["0", "1", "2"],
            alphabet: ["x", "y"],
            transitions: {
                "0": { x: "1", y: "0" },
                "1": { x: "2", y: "0" },
                "2": { x: "0", y: "0" },
            },
        };
        const frames = collect(input);
        checkFrames(frames);
        const last = frames.at(-1) as VisualFrame;
        const word = last.meta["word"] as string;
        expect(word.length).toBe(shortestLength(input));
        expect(applyWord(input, word).length).toBe(1);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
