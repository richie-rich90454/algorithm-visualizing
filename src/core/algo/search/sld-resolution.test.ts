/**
 * sld-resolution.test.ts – Least-fixpoint oracle for the logic program.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sld-resolution";

interface T {
    n: string;
    a: T[];
}

interface Clause {
    head: string;
    body?: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function parse(text: string): T {
    let i = 0;
    const skip = (): void => {
        while (text[i] === " ") i += 1;
    };
    const one = (): T => {
        skip();
        let name = "";
        while (i < text.length && /[A-Za-z0-9_]/.test(text[i] as string)) {
            name += text[i];
            i += 1;
        }
        skip();
        const args: T[] = [];
        if (text[i] === "(") {
            i += 1;
            while (true) {
                args.push(one());
                skip();
                if (text[i] === ",") {
                    i += 1;
                    continue;
                }
                if (text[i] === ")") {
                    i += 1;
                    break;
                }
                throw new Error("bad term");
            }
        }
        return { n: name, a: args };
    };
    return one();
}

function key(term: T): string {
    return term.a.length === 0 ? term.n : `${term.n}(${term.a.map(key).join(", ")})`;
}

function collectVariables(term: T, into: Set<string> = new Set()): Set<string> {
    if (term.a.length === 0 && /^[A-Z]/.test(term.n)) into.add(term.n);
    for (const arg of term.a) collectVariables(arg, into);
    return into;
}

function collectConstants(term: T, into: Set<string> = new Set()): Set<string> {
    if (term.a.length === 0 && !/^[A-Z]/.test(term.n)) into.add(term.n);
    for (const arg of term.a) collectConstants(arg, into);
    return into;
}

function substitute(term: T, env: Map<string, T>): T {
    if (term.a.length === 0 && /^[A-Z]/.test(term.n) && env.has(term.n))
        return env.get(term.n) as T;
    return { n: term.n, a: term.a.map((arg) => substitute(arg, env)) };
}

function assignments(names: string[], constants: string[]): Map<string, T>[] {
    let result: Map<string, T>[] = [new Map()];
    for (const name of names) {
        const next: Map<string, T>[] = [];
        for (const partial of result) {
            for (const constant of constants) {
                const copy = new Map(partial);
                copy.set(name, { n: constant, a: [] });
                next.push(copy);
            }
        }
        result = next;
    }
    return result;
}

function leastFixpoint(program: Clause[]): { atoms: Set<string>; constants: string[] } {
    const clauses = program.map((clause) => ({
        head: parse(clause.head),
        body: (clause.body ?? []).map(parse),
    }));
    const constantSet = new Set<string>();
    for (const clause of clauses) {
        collectConstants(clause.head, constantSet);
        for (const atom of clause.body) collectConstants(atom, constantSet);
    }
    const constants = [...constantSet].sort();
    const atoms = new Set<string>();
    let changed = true;
    while (changed) {
        changed = false;
        for (const clause of clauses) {
            const names = new Set<string>();
            collectVariables(clause.head, names);
            for (const atom of clause.body) collectVariables(atom, names);
            for (const env of assignments([...names], constants)) {
                const head = key(substitute(clause.head, env));
                if (atoms.has(head)) continue;
                if (clause.body.every((atom) => atoms.has(key(substitute(atom, env))))) {
                    atoms.add(head);
                    changed = true;
                }
            }
        }
    }
    return { atoms, constants };
}

function queryAnswers(queryText: string, program: Clause[]): string[] {
    const query = parse(queryText);
    const { atoms, constants } = leastFixpoint(program);
    const names = [...collectVariables(query)];
    const answers = new Set<string>();
    for (const env of assignments(names, constants)) {
        const ground = key(substitute(query, env));
        if (atoms.has(ground)) answers.add(ground);
    }
    return [...answers].sort();
}

function reported(frames: VisualFrame[]): string[] {
    const last = frames[frames.length - 1] as VisualFrame;
    const text = String(last.meta.answers);
    return text.length === 0 ? [] : text.split(";").sort();
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("tree");
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.entities.length).toBeGreaterThan(0);
        for (const entity of frame.entities) expect(entity.type).toBe("node");
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    }
}

describe("SLD Resolution", () => {
    it("finds the answer to the default ground query", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames, true);
        const program = (mod.defaultInput as { program: Clause[] }).program;
        expect(reported(frames)).toEqual(queryAnswers("ancestor(tom, ann)", program));
    });

    it("enumerates every answer for a non-ground query", () => {
        const program = (mod.defaultInput as { program: Clause[] }).program;
        const frames = collect({ program, query: "ancestor(tom, Who)" });
        checkFrames(frames);
        expect(reported(frames)).toEqual(queryAnswers("ancestor(tom, Who)", program));
    });

    it("reports no answer for an unreachable query", () => {
        const program = (mod.defaultInput as { program: Clause[] }).program;
        const frames = collect({ program, query: "ancestor(ann, tom)" });
        checkFrames(frames);
        expect(reported(frames)).toEqual([]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });
});
