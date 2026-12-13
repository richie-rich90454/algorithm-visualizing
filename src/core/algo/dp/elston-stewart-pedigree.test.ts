/**
 * elston-stewart-pedigree.test.ts – Companion test with an exhaustive genotype oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./elston-stewart-pedigree";

interface Person {
    id: string;
    mother: string | null;
    father: string | null;
    affected: boolean;
}

interface Input {
    people: Person[];
    alleleFrequency: number;
    penetrance: { aa: number; Aa: number; AA: number };
}

function finalFrame(input: unknown) {
    let last;
    for (const frame of mod.run(input)) {
        last = frame;
    }
    if (!last) throw new Error("no frames");
    return last;
}

function logAdd(a: number, b: number): number {
    if (a === -Infinity) return b;
    if (b === -Infinity) return a;
    const m = Math.max(a, b);
    return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}

function transmission(child: number, father: number, mother: number): number {
    const fromFather = [1 - father / 2, father / 2];
    const fromMother = [1 - mother / 2, mother / 2];
    let total = 0;
    for (let a = 0; a < 2; a += 1) {
        for (let b = 0; b < 2; b += 1) {
            if (a + b === child) total += (fromFather[a] as number) * (fromMother[b] as number);
        }
    }
    return total;
}

/** Independent oracle: log-sum-exp over all 3^n genotype assignments. */
function bruteLogLikelihood(input: Input): number {
    const { people, alleleFrequency: q, penetrance } = input;
    const byId = new Map(people.map((p) => [p.id, p]));
    const prior = [(1 - q) * (1 - q), 2 * q * (1 - q), q * q];
    const penetranceOf = (g: number, affected: boolean): number => {
        const value = g === 0 ? penetrance.aa : g === 1 ? penetrance.Aa : penetrance.AA;
        return affected ? value : 1 - value;
    };
    let total = -Infinity;
    const n = people.length;
    for (let mask = 0; mask < 3 ** n; mask += 1) {
        const genotype = new Map<string, number>();
        let rest = mask;
        for (let i = n - 1; i >= 0; i -= 1) {
            genotype.set((people[i] as Person).id, rest % 3);
            rest = Math.floor(rest / 3);
        }
        let logp = 0;
        for (const person of people) {
            const g = genotype.get(person.id) as number;
            if (!person.father && !person.mother) {
                logp += Math.log(prior[g] as number);
            } else if (person.father && person.mother) {
                const father = genotype.get(person.father);
                const mother = genotype.get(person.mother);
                if (father === undefined || mother === undefined) continue;
                logp += Math.log(transmission(g, father, mother));
            }
            logp += Math.log(penetranceOf(g, person.affected));
        }
        total = logAdd(total, logp);
    }
    return total;
}

describe("ElstonStewartPedigree", () => {
    it("yields well-formed frames", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
        expect(first.value?.layout).toBe("point");
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(9);
        }
    });

    it("matches exhaustive genotype enumeration", () => {
        const input = mod.defaultInput as Input;
        const last = finalFrame(input);
        expect(Number(last.meta["logLikelihood"])).toBeCloseTo(bruteLogLikelihood(input), 9);
        expect(Number(last.meta["likelihood"])).toBeGreaterThan(0);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThan(0);
    });
});
