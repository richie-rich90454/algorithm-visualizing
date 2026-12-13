/**
 * itg-alignment.test.ts - Exhaustive matching oracle with an independent ITG
 * realizability check, alignment validity, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./itg-alignment";
import type { VisualFrame } from "@/types";

interface Input {
    source: string[];
    target: string[];
    dictionary: Array<[string, string]>;
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

type Pair = [number, number];

/** Recursively decide whether an alignment has an ITG parse. */
function realizable(pairs: Pair[], i1: number, i2: number, j1: number, j2: number): boolean {
    if (pairs.length <= 1) return true;
    const split = (orientation: "straight" | "inverted", i: number, j: number): boolean => {
        const left: Pair[] = [];
        const right: Pair[] = [];
        for (const [s, t] of pairs) {
            const inLeft = orientation === "straight" ? s < i && t < j : s < i && t >= j;
            const inRight = orientation === "straight" ? s >= i && t >= j : s >= i && t < j;
            if (inLeft) left.push([s, t]);
            else if (inRight) right.push([s, t]);
            else return false;
        }
        if (left.length === 0 || right.length === 0) return false;
        const leftSpan = orientation === "straight" ? [i1, i, j1, j] : [i1, i, j, j2];
        const rightSpan = orientation === "straight" ? [i, i2, j, j2] : [i, i2, j1, j];
        return realizable(left, leftSpan[0]!, leftSpan[1]!, leftSpan[2]!, leftSpan[3]!) &&
            realizable(right, rightSpan[0]!, rightSpan[1]!, rightSpan[2]!, rightSpan[3]!);
    };
    for (let i = i1 + 1; i < i2; i += 1) {
        for (let j = j1; j <= j2; j += 1) {
            if (split("straight", i, j) || split("inverted", i, j)) return true;
        }
    }
    for (let j = j1 + 1; j < j2; j += 1) {
        for (let i = i1; i <= i2; i += 1) {
            if (split("straight", i, j) || split("inverted", i, j)) return true;
        }
    }
    return false;
}

/** Enumerate every partial matching and keep the largest realizable one. */
function oracle({ source, target, dictionary }: Input): number {
    const allowed = new Set(dictionary.map(([s, t]) => `${s}|${t}`));
    const n = source.length;
    const m = target.length;
    let best = 0;
    const walk = (s: number, used: boolean[], pairs: Pair[]): void => {
        if (s === n) {
            if (pairs.length > best && realizable(pairs, 0, n, 0, m)) best = pairs.length;
            return;
        }
        walk(s + 1, used, pairs);
        for (let t = 0; t < m; t += 1) {
            if (used[t] || !allowed.has(`${source[s]}|${target[t]}`)) continue;
            used[t] = true;
            pairs.push([s, t]);
            walk(s + 1, used, pairs);
            pairs.pop();
            used[t] = false;
        }
    };
    walk(0, new Array<boolean>(m).fill(false), []);
    return best;
}

function checkFrames(frames: VisualFrame[], words: number): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities).toHaveLength(words);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.directed).toBe(false);
        }
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("ITG word alignment", () => {
    const input = mod.defaultInput as Input;

    it("finds the maximum realizable matching", () => {
        const final = drain(input).at(-1)!;
        expect(Number(final.meta["spanScore"])).toBe(oracle(input));
        expect(Number(final.meta["score"])).toBe(oracle(input));
    });

    it("returns a valid, realizable alignment with one use per word", () => {
        const final = drain(input).at(-1)!;
        const pairs = (final.meta["alignment"] as string[]).map((entry) => entry.split("-").map(Number) as Pair);
        expect(pairs.length).toBe(Number(final.meta["score"]));
        expect(new Set(pairs.map(([s]) => s)).size).toBe(pairs.length);
        expect(new Set(pairs.map(([, t]) => t)).size).toBe(pairs.length);
        for (const [s, t] of pairs) {
            expect(input.dictionary.some(([a, b]) => a === input.source[s] && b === input.target[t])).toBe(true);
        }
        expect(realizable(pairs, 0, input.source.length, 0, input.target.length)).toBe(true);
    });

    it("handles empty matches and crossing alignments", () => {
        const none = drain({ source: ["a", "b"], target: ["x", "y"], dictionary: [["a", "z"]] }).at(-1)!;
        expect(Number(none.meta["score"])).toBe(0);
        expect(none.meta["alignment"]).toEqual([]);

        const crossing: Input = {
            source: ["a", "b"],
            target: ["x", "y"],
            dictionary: [["a", "x"], ["a", "y"], ["b", "x"]],
        };
        expect(Number(drain(crossing).at(-1)!.meta["score"])).toBe(oracle(crossing));
        expect(oracle(crossing)).toBe(2);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(input);
        checkFrames(frames, input.source.length + input.target.length);
        const seen = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
