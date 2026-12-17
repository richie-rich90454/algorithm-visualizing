/**
 * ctl-model-checking.test.ts – Oracle-based tests for CTL Model Checking.
 */

import { describe, expect, it } from "vitest";
import ctl from "./ctl-model-checking";
import type { VisualFrame } from "@/types";

const STATES = [0, 1, 2, 3, 4];
const EDGES: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 1],
    [0, 3],
    [3, 4],
    [4, 4],
    [3, 0],
];
const PROPS: Record<string, number[]> = { p: [0, 1], q: [4] };

type F =
    | { k: "atom"; n: string }
    | { k: "not"; c: F }
    | { k: "and" | "or" | "implies"; l: F; r: F }
    | { k: "EX" | "AX" | "EF" | "AF" | "EG" | "AG"; c: F };

const succ = (state: number): number[] =>
    EDGES.filter(([from]) => from === state).map(([, to]) => to);

/** Transitive closure inside a set, computed by repeated relaxation. */
function reachesWithin(from: number, to: number, set: Set<number>): boolean {
    const seen = new Set<number>([from]);
    const stack = [from];
    while (stack.length > 0) {
        const state = stack.pop() as number;
        if (state === to) return true;
        for (const next of succ(state)) {
            if (set.has(next) && !seen.has(next)) {
                seen.add(next);
                stack.push(next);
            }
        }
    }
    return false;
}

/** States that can reach an infinite path staying inside the set. */
function canReachCycleWithin(set: Set<number>): Set<number> {
    const onCycle = new Set(
        [...set].filter((state) =>
            succ(state).some((next) => set.has(next) && reachesWithin(next, state, set)),
        ),
    );
    const result = new Set<number>();
    for (const state of set) {
        if ([...onCycle].some((cycle) => reachesWithin(state, cycle, set))) result.add(state);
    }
    return result;
}

function reachableTo(target: Set<number>): Set<number> {
    const result = new Set(target);
    let changed = true;
    while (changed) {
        changed = false;
        for (const state of STATES) {
            if (!result.has(state) && succ(state).some((next) => result.has(next))) {
                result.add(state);
                changed = true;
            }
        }
    }
    return result;
}

function preExists(target: Set<number>): Set<number> {
    return new Set(STATES.filter((state) => succ(state).some((next) => target.has(next))));
}
function preForall(target: Set<number>): Set<number> {
    return new Set(STATES.filter((state) => succ(state).every((next) => target.has(next))));
}

/** Independent oracle using reachability and cycle reasoning, not fixed points. */
function oracle(node: F): Set<number> {
    const all = new Set(STATES);
    const complement = (set: Set<number>): Set<number> =>
        new Set([...all].filter((state) => !set.has(state)));
    switch (node.k) {
        case "atom":
            return new Set(PROPS[node.n] ?? []);
        case "not":
            return complement(oracle(node.c));
        case "and": {
            const left = oracle(node.l);
            return new Set([...oracle(node.r)].filter((state) => left.has(state)));
        }
        case "or": {
            const result = oracle(node.l);
            for (const state of oracle(node.r)) result.add(state);
            return result;
        }
        case "implies": {
            const left = oracle(node.l);
            const right = oracle(node.r);
            return new Set([...all].filter((state) => !left.has(state) || right.has(state)));
        }
        case "EX":
            return preExists(oracle(node.c));
        case "AX":
            return preForall(oracle(node.c));
        case "EF":
            return reachableTo(oracle(node.c));
        case "AF":
            return complement(canReachCycleWithin(complement(oracle(node.c))));
        case "EG":
            return canReachCycleWithin(oracle(node.c));
        case "AG":
            return complement(reachableTo(complement(oracle(node.c))));
    }
}

const atom = (n: string): F => ({ k: "atom", n });
const not = (c: F): F => ({ k: "not", c });
const and = (l: F, r: F): F => ({ k: "and", l, r });
const or = (l: F, r: F): F => ({ k: "or", l, r });
const implies = (l: F, r: F): F => ({ k: "implies", l, r });
const unary = (k: "EX" | "AX" | "EF" | "AF" | "EG" | "AG", c: F): F => ({ k, c });

function collect(input: unknown): VisualFrame[] {
    return [...ctl.run(input)];
}

describe("CTLModelChecking", () => {
    const cases: { source: string; ast: F }[] = [
        {
            source: "(AG (p -> AF q) & EG q) | EX p",
            ast: or(
                and(
                    unary("AG", implies(atom("p"), unary("AF", atom("q")))),
                    unary("EG", atom("q")),
                ),
                unary("EX", atom("p")),
            ),
        },
        { source: "AF p", ast: unary("AF", atom("p")) },
        { source: "EG (p | q)", ast: unary("EG", or(atom("p"), atom("q"))) },
        { source: "EX (p & q)", ast: unary("EX", and(atom("p"), atom("q"))) },
        { source: "AG (q -> AX p)", ast: unary("AG", implies(atom("q"), unary("AX", atom("p")))) },
        { source: "EF (p & !q)", ast: unary("EF", and(atom("p"), not(atom("q")))) },
    ];

    it("agrees with the independent oracle on several formulas", () => {
        for (const { source, ast } of cases) {
            const last = collect({ formula: source }).at(-1) as VisualFrame;
            const expected = [...oracle(ast)].sort((a, b) => a - b);
            expect(last.meta.label, source).toEqual(expected);
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(ctl.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(ctl.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line in the default run", () => {
        const used = new Set(collect(ctl.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (ctl.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(ctl.defaultInput);
        const second = collect(ctl.defaultInput);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("handles malformed input without throwing", () => {
        expect(() => collect(null)).not.toThrow();
        expect(() => collect({ formula: "(((" })).not.toThrow();
        expect(() => collect({ formula: 42 })).not.toThrow();
    });
});
