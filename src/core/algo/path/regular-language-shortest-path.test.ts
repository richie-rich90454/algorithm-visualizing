/**
 * regular-language-shortest-path.test.ts – Independent product-graph BFS oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import regularLanguage from "./regular-language-shortest-path";

interface Task {
    vertices: string[];
    edges: Array<[string, string, string]>;
    start: string;
    target: string;
    automaton: Record<string, Record<string, string>>;
    startState: string;
    acceptStates: string[];
}

const task = regularLanguage.defaultInput as Task;

/** Plain BFS over an explicitly built product graph, written independently. */
function oracleDistance(input: Task): number {
    const start = `${input.start}|${input.startState}`;
    const seen = new Set<string>([start]);
    const queue: Array<[string, number]> = [[start, 0]];
    while (queue.length > 0) {
        const [key, distance] = queue.shift() as [string, number];
        const [vertex, state] = key.split("|") as [string, string];
        if (vertex === input.target && input.acceptStates.includes(state)) {
            return distance;
        }
        for (const [from, to, symbol] of input.edges) {
            if (from !== vertex) {
                continue;
            }
            const nextState = input.automaton[state]?.[symbol];
            if (nextState === undefined) {
                continue;
            }
            const next = `${to}|${nextState}`;
            if (!seen.has(next)) {
                seen.add(next);
                queue.push([next, distance + 1]);
            }
        }
    }
    return -1;
}

/** Run the DFA over a word, returning the final state or undefined. */
function simulate(input: Task, word: string): string | undefined {
    let state: string | undefined = input.startState;
    for (const symbol of word) {
        if (state === undefined) {
            return undefined;
        }
        state = input.automaton[state]?.[symbol];
    }
    return state;
}

/** Drain the generator, failing loudly if it never stops. */
function drain(): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of regularLanguage.run(regularLanguage.defaultInput)) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("RegularLanguageShortestPath", () => {
    it("finds the same shortest distance as the independent product BFS", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta.distance).toBe(oracleDistance(task));
        expect(final.meta.accepted).toBe(true);
    });

    it("returns a path whose word is accepted", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        const labels = String(final.meta.labels);
        const state = simulate(task, labels);
        expect(state).toBeDefined();
        expect(task.acceptStates).toContain(state);
        expect(labels.length).toBe(final.meta.distance);
    });

    it("emits well-formed graph frames with sequential step numbers", () => {
        const frames = drain();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(7);
        });
    });

    it("terminates and is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
