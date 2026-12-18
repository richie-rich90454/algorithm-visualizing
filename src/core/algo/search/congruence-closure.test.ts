/**
 * congruence-closure.test.ts – Property tests for Congruence Closure.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { solveCongruence, type CongruenceProblem, type Term } from "./congruence-closure";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const leaf = (name: string): Term => ({ op: name, args: [] });
const apply = (op: string, ...args: Term[]): Term => ({ op, args });

function key(term: Term): string {
    return term.args.length === 0 ? term.op : `${term.op}(${term.args.map(key).join(",")})`;
}

function collect(term: Term, into: Map<string, Term>): void {
    into.set(key(term), term);
    for (const argument of term.args) collect(argument, into);
}

/** Independent oracle: enumerate all Herbrand partitions consistent with congruence. */
function oracle(problem: CongruenceProblem): { satisfiable: boolean; equal: boolean } {
    const table = new Map<string, Term>();
    for (const [left, right] of [...problem.equalities, ...problem.disequalities, problem.query]) {
        collect(left, table);
        collect(right, table);
    }
    const terms = [...table.values()];
    const index = new Map<string, number>(
        [...table.keys()].map((termKey, position) => [termKey, position]),
    );

    const partitions = (count: number): number[][] => {
        const blocks = new Array<number>(count).fill(0);
        const results: number[][] = [];
        const place = (position: number, used: number): void => {
            if (position === count) {
                results.push([...blocks]);
                return;
            }
            for (let block = 0; block <= used; block += 1) {
                blocks[position] = block;
                place(position + 1, block === used ? used + 1 : used);
            }
        };
        place(0, 0);
        return results;
    };

    let satisfiable = false;
    let equal = true;
    for (const blocks of partitions(terms.length)) {
        const cls = (term: Term): number => blocks[index.get(key(term)) as number] as number;
        if (!problem.equalities.every(([left, right]) => cls(left) === cls(right))) continue;
        if (!problem.disequalities.every(([left, right]) => cls(left) !== cls(right))) continue;
        let congruent = true;
        for (let i = 0; i < terms.length && congruent; i += 1) {
            for (let j = i + 1; j < terms.length && congruent; j += 1) {
                const left = terms[i] as Term;
                const right = terms[j] as Term;
                if (left.op !== right.op || left.args.length !== right.args.length) continue;
                const argsEqual = left.args.every(
                    (argument, position) => cls(argument) === cls(right.args[position] as Term),
                );
                if (argsEqual && cls(left) !== cls(right)) congruent = false;
            }
        }
        if (!congruent) continue;
        satisfiable = true;
        if (cls(problem.query[0]) !== cls(problem.query[1])) equal = false;
    }
    return { satisfiable, equal };
}

function collectFrames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
    });
}

describe("Congruence Closure", () => {
    it("proves the default query by congruence", () => {
        const problem = mod.defaultInput as CongruenceProblem;
        const solution = solveCongruence(problem);
        expect(solution.satisfiable).toBe(true);
        expect(solution.queryEqual).toBe(true);
        const reference = oracle(problem);
        expect(reference.satisfiable).toBe(true);
        expect(reference.equal).toBe(true);
    });

    it("agrees with interpretation enumeration on seeded random problems", () => {
        const rng = mulberry32(5150);
        const constants = ["a", "b"];
        const pool: Term[] = [...constants.map(leaf)];
        for (const constant of constants) pool.push(apply("f", leaf(constant)));
        for (const constant of constants) pool.push(apply("f", apply("f", leaf(constant))));
        for (let trial = 0; trial < 60; trial += 1) {
            const pick = (): Term => pool[Math.floor(rng() * pool.length)] as Term;
            const equalities = Array.from(
                { length: Math.floor(rng() * 3) },
                () => [pick(), pick()] as [Term, Term],
            );
            const disequalities = rng() < 0.25 ? [[pick(), pick()] as [Term, Term]] : [];
            const problem: CongruenceProblem = {
                equalities,
                disequalities,
                query: [pick(), pick()],
            };
            const solution = solveCongruence(problem);
            const reference = oracle(problem);
            expect(solution.satisfiable, `trial ${trial} satisfiability`).toBe(
                reference.satisfiable,
            );
            if (reference.satisfiable) {
                expect(solution.queryEqual, `trial ${trial} query`).toBe(reference.equal);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collectFrames(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber as number));
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = collectFrames(mod.defaultInput);
        const second = collectFrames(mod.defaultInput);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(500);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});
