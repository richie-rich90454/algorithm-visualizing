/**
 * markov-logic-network.test.ts - Independent grounding and MAP oracle, frame
 * shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./markov-logic-network";
import type { VisualFrame } from "@/types";

interface AtomRef {
    predicate: string;
    args: string[];
    negated: boolean;
}

interface Formula {
    weight: number;
    clauses: AtomRef[][];
}

interface Input {
    constants: string[];
    predicates: { name: string; arity: number }[];
    formulas: Formula[];
    evidence: { atom: string; value: boolean }[];
}

function product(constants: string[], count: number): string[][] {
    let rows: string[][] = [[]];
    for (let i = 0; i < count; i += 1) {
        const next: string[][] = [];
        for (const row of rows) {
            for (const constant of constants) {
                next.push([...row, constant]);
            }
        }
        rows = next;
    }
    return rows;
}

/** Independent atom enumeration and MAP search over the raw logical input. */
function oracle(input: Input): { score: number; world: string } {
    const atoms: string[] = [];
    for (const predicate of input.predicates) {
        for (const args of product(input.constants, predicate.arity)) {
            atoms.push(`${predicate.name}(${args.join(",")})`);
        }
    }
    const ground: { weight: number; clauses: { atom: string; negated: boolean }[][] }[] = [];
    for (const formula of input.formulas) {
        const localVariables: string[] = [];
        for (const clause of formula.clauses) {
            for (const literal of clause) {
                for (const argument of literal.args) {
                    if (argument.startsWith("$") && !localVariables.includes(argument.slice(1))) {
                        localVariables.push(argument.slice(1));
                    }
                }
            }
        }
        const localBindings = product(input.constants, localVariables.length).map(
            (row) => new Map(localVariables.map((variable, index) => [variable, row[index] ?? ""])),
        );
        for (const binding of localBindings) {
            ground.push({
                weight: formula.weight,
                clauses: formula.clauses.map((clause) =>
                    clause.map((literal) => ({
                        atom: `${literal.predicate}(${literal.args.map((argument) => (argument.startsWith("$") ? binding.get(argument.slice(1)) ?? "" : argument)).join(",")})`,
                        negated: literal.negated,
                    })),
                ),
            });
        }
    }
    const evidence = new Map(input.evidence.map((entry) => [entry.atom, entry.value]));
    const free = atoms.filter((atom) => !evidence.has(atom));
    let best = -Infinity;
    let bestWorld = "";
    for (let mask = 0; mask < 1 << free.length; mask += 1) {
        const world = new Map(atoms.map((atom) => [atom, evidence.get(atom) ?? false]));
        free.forEach((atom, index) => world.set(atom, (mask & (1 << index)) !== 0));
        let score = 0;
        for (const formula of ground) {
            const satisfied = formula.clauses.every((clause) =>
                clause.some((literal) => (world.get(literal.atom) ?? false) !== literal.negated),
            );
            if (satisfied) {
                score += formula.weight;
            }
        }
        if (score > best) {
            best = score;
            bestWorld = atoms.map((atom) => (world.get(atom) ? 1 : 0)).join("");
        }
    }
    return { score: best, world: bestWorld };
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Markov Logic Network (MAP)", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent enumeration of every world", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const expected = oracle(input);
        expect(Number(final?.meta["bestScore"])).toBeCloseTo(expected.score, 12);
        expect(String(final?.meta["bestWorld"])).toBe(expected.world);
        input.evidence.forEach((entry) => {
            const index = final?.entities.findIndex((entity) => entity.metadata["atom"] === entry.atom) ?? -1;
            expect(index).toBeGreaterThanOrEqual(0);
            expect(Boolean(final?.entities[index]?.metadata["value"])).toBe(entry.value);
        });
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
