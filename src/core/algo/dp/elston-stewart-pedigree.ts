/**
 * elston-stewart-pedigree.ts – Elston-Stewart Pedigree Peeling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Elston-Stewart computes the likelihood of observed phenotypes on a pedigree
 * by variable elimination. Each person has a genotype in {aa, Aa, AA}, a
 * founder prior from Hardy-Weinberg, a Mendelian transmission factor from the
 * two parents, and a penetrance factor for the observed phenotype. Peeling
 * eliminates people from the youngest generation upward: multiply every
 * factor mentioning the person, sum over the three genotypes, and pass the
 * resulting message to the remaining relatives.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · 3^(w+1)) – w is the induced width of the elimination order
 *   Space: O(3^w) for the largest factor table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Living (not yet eliminated) people are BLUE nodes (visited).
 *   - The person being peeled is YELLOW (comparing).
 *   - Eliminated people are GREEN (sorted).
 *   - Affected phenotypes are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The likelihood is the sum over all genotype assignments consistent
 *     with the phenotypes.
 *   - Peeling order determines the induced width, not the answer.
 *   - Each message is a function of the neighbors of the eliminated person.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Person {
    id: string;
    mother: string | null;
    father: string | null;
    affected: boolean;
}

interface Factor {
    vars: string[];
    values: number[];
}

const GENOTYPES = 3;
const DEFAULT_PEOPLE: Person[] = [
    { id: "F0", mother: null, father: null, affected: false },
    { id: "M0", mother: null, father: null, affected: false },
    { id: "C1", mother: "M0", father: "F0", affected: true },
    { id: "S1", mother: null, father: null, affected: false },
    { id: "G1", mother: "S1", father: "C1", affected: true },
    { id: "C2", mother: "M0", father: "F0", affected: false },
];
const DEFAULT_ALLELE_FREQUENCY = 0.2;
const DEFAULT_PENETRANCE = { aa: 0.01, Aa: 0.5, AA: 0.9 };

function power3(exponent: number): number {
    return 3 ** exponent;
}

function decode(index: number, count: number): number[] {
    const digits = new Array<number>(count).fill(0);
    let rest = index;
    for (let i = count - 1; i >= 0; i -= 1) {
        digits[i] = rest % GENOTYPES;
        rest = Math.floor(rest / GENOTYPES);
    }
    return digits;
}

function project(assignment: number[], union: string[], sub: string[]): number {
    let index = 0;
    for (const v of sub) {
        index = index * GENOTYPES + (assignment[union.indexOf(v)] ?? 0);
    }
    return index;
}

function multiply(a: Factor, b: Factor): Factor {
    const vars = [...a.vars, ...b.vars.filter((v) => !a.vars.includes(v))];
    const values = new Array<number>(power3(vars.length)).fill(0);
    for (let index = 0; index < values.length; index += 1) {
        const assignment = decode(index, vars.length);
        values[index] =
            (a.values[project(assignment, vars, a.vars)] ?? 0) *
            (b.values[project(assignment, vars, b.vars)] ?? 0);
    }
    return { vars, values };
}

function sumOut(factor: Factor, variable: string): Factor {
    const vars = factor.vars.filter((v) => v !== variable);
    const values = new Array<number>(power3(vars.length)).fill(0);
    const position = factor.vars.indexOf(variable);
    for (let index = 0; index < values.length; index += 1) {
        const assignment = decode(index, vars.length);
        let total = 0;
        for (let g = 0; g < GENOTYPES; g += 1) {
            const full: number[] = [];
            let cursor = 0;
            for (let k = 0; k < factor.vars.length; k += 1) {
                if (k === position) full.push(g);
                else full.push(assignment[cursor++] ?? 0);
            }
            let fIndex = 0;
            for (const value of full) fIndex = fIndex * GENOTYPES + value;
            total += factor.values[fIndex] ?? 0;
        }
        values[index] = total;
    }
    return { vars, values };
}

/** Mendelian probability of a child genotype given the parents' genotypes. */
function transmission(child: number, father: number, mother: number): number {
    // Genotype index equals the number of A alleles, so a parent transmits A
    // with probability index / 2 and a with the complement.
    const pAFromFather = father / 2;
    const pAFromMother = mother / 2;
    const fromFather = [1 - pAFromFather, pAFromFather] as const;
    const fromMother = [1 - pAFromMother, pAFromMother] as const;
    let total = 0;
    for (let a = 0; a < 2; a += 1) {
        for (let b = 0; b < 2; b += 1) {
            if (a + b === child) total += (fromFather[a] ?? 0) * (fromMother[b] ?? 0);
        }
    }
    return total;
}

function generationOf(people: Person[]): Map<string, number> {
    const byId = new Map(people.map((p) => [p.id, p]));
    const memo = new Map<string, number>();
    const visit = (id: string, stack: Set<string>): number => {
        if (memo.has(id)) return memo.get(id) as number;
        if (stack.has(id)) return 0;
        const person = byId.get(id);
        if (!person) return 0;
        stack.add(id);
        let gen = 0;
        if (person.father) gen = Math.max(gen, visit(person.father, stack) + 1);
        if (person.mother) gen = Math.max(gen, visit(person.mother, stack) + 1);
        stack.delete(id);
        memo.set(id, gen);
        return gen;
    };
    for (const p of people) visit(p.id, new Set());
    return memo;
}

function makeScene(
    people: Person[],
    generations: Map<string, number>,
    current: string | null,
    eliminated: Set<string>,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const perGeneration = new Map<number, number>();
    const entities: VisualEntity[] = people.map((person) => {
        const generation = generations.get(person.id) ?? 0;
        const slot = perGeneration.get(generation) ?? 0;
        perGeneration.set(generation, slot + 1);
        let state: VisualEntity["state"] = "visited";
        if (eliminated.has(person.id)) state = "sorted";
        if (person.affected) state = "highlight";
        if (person.id === current) state = "comparing";
        return {
            id: `person-${person.id}`,
            type: "node",
            label: person.id,
            value: person.id,
            state,
            x: slot * 120,
            y: generation * 120,
            width: 0,
            height: 0,
            metadata: {
                generation,
                affected: person.affected,
                eliminated: eliminated.has(person.id),
            },
        };
    });
    const edges: VisualEdge[] = [];
    for (const person of people) {
        if (person.father) {
            edges.push({
                id: `edge-${person.father}-${person.id}`,
                sourceId: `person-${person.father}`,
                targetId: `person-${person.id}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
        if (person.mother) {
            edges.push({
                id: `edge-${person.mother}-${person.id}`,
                sourceId: `person-${person.mother}`,
                targetId: `person-${person.id}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    for (const person of people) {
        if (person.father && person.mother) {
            edges.push({
                id: `mating-${person.father}-${person.mother}`,
                sourceId: `person-${person.father}`,
                targetId: `person-${person.mother}`,
                label: "mating",
                state: "idle",
                directed: false,
            });
        }
    }
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            people?: Person[];
            alleleFrequency?: number;
            penetrance?: { aa: number; Aa: number; AA: number };
        } | null) ?? {};
    // shortcut: factor tables grow like 3^width, cap the pedigree size
    const people =
        Array.isArray(task.people) && task.people.length > 0
            ? task.people.slice(0, 12)
            : DEFAULT_PEOPLE;
    const q =
        typeof task.alleleFrequency === "number" && Number.isFinite(task.alleleFrequency)
            ? Math.max(0, Math.min(1, task.alleleFrequency))
            : DEFAULT_ALLELE_FREQUENCY;
    const rawPen = task.penetrance ?? DEFAULT_PENETRANCE;
    const clampPen = (value: unknown, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value)
            ? Math.max(0, Math.min(1, value))
            : fallback;
    const pen = {
        aa: clampPen(rawPen.aa, DEFAULT_PENETRANCE.aa),
        Aa: clampPen(rawPen.Aa, DEFAULT_PENETRANCE.Aa),
        AA: clampPen(rawPen.AA, DEFAULT_PENETRANCE.AA),
    };
    const byId = new Map(people.map((p) => [p.id, p]));
    const generations = generationOf(people);
    const eliminated = new Set<string>();
    let step = 0;

    const scenes = (current: string | null): { entities: VisualEntity[]; edges: VisualEdge[] } =>
        makeScene(people, generations, current, eliminated);

    // Frame 0: founders and their genotype priors.
    {
        const scene = scenes(null);
        yield {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description: `Pedigree with ${people.length} people; founder allele frequency ${q}.`,
            codeLineNumber: 0,
            layout: "point",
            meta: { people: people.length, alleleFrequency: q },
        };
        step += 1;
    }

    const factors: Factor[] = [];

    // Founder priors.
    for (const person of people) {
        if (!person.mother && !person.father) {
            factors.push({
                vars: [person.id],
                values: [(1 - q) * (1 - q), 2 * q * (1 - q), q * q],
            });
        }
    }
    {
        const scene = scenes(null);
        yield {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description: `Created ${factors.length} founder prior factor(s) from Hardy-Weinberg.`,
            codeLineNumber: 0,
            layout: "point",
            meta: { factors: factors.length },
        };
        step += 1;
    }

    // Transmission factors.
    let transmissions = 0;
    for (const person of people) {
        if (person.mother && person.father && byId.has(person.mother) && byId.has(person.father)) {
            const values = new Array<number>(27).fill(0);
            for (let child = 0; child < GENOTYPES; child += 1) {
                for (let father = 0; father < GENOTYPES; father += 1) {
                    for (let mother = 0; mother < GENOTYPES; mother += 1) {
                        const index = child * 9 + father * 3 + mother;
                        values[index] = transmission(child, father, mother);
                    }
                }
            }
            factors.push({ vars: [person.id, person.father, person.mother], values });
            transmissions += 1;
        }
    }
    {
        const scene = scenes(null);
        yield {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description: `Created ${transmissions} Mendelian transmission factor(s).`,
            codeLineNumber: 1,
            layout: "point",
            meta: { factors: factors.length },
        };
        step += 1;
    }

    // Penetrance factors.
    for (const person of people) {
        const affected = person.affected;
        factors.push({
            vars: [person.id],
            values: [
                affected ? pen.aa : 1 - pen.aa,
                affected ? pen.Aa : 1 - pen.Aa,
                affected ? pen.AA : 1 - pen.AA,
            ],
        });
    }
    {
        const scene = scenes(null);
        yield {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description: `Created ${people.length} penetrance factor(s) for the observed phenotypes.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { factors: factors.length },
        };
        step += 1;
    }

    // Elimination order: youngest generation first.
    const order = [...people]
        .map((p) => p.id)
        .sort(
            (a, b) => (generations.get(b) ?? 0) - (generations.get(a) ?? 0) || a.localeCompare(b),
        );

    {
        const scene = scenes(null);
        yield {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description: `Elimination order (youngest first): ${order.join(", ")}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { order: [...order] },
        };
        step += 1;
    }

    let maxFactor = 0;
    for (const variable of order) {
        const scene = scenes(variable);
        yield {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description: `Peel ${variable}: gather every factor that mentions it.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { variable, factors: factors.length },
        };
        step += 1;

        const involved = factors.filter((f) => f.vars.includes(variable));
        if (involved.length === 0) {
            eliminated.add(variable);
            continue;
        }

        // Multiply.
        let joint: Factor = involved[0] as Factor;
        for (let i = 1; i < involved.length; i += 1) {
            joint = multiply(joint, involved[i] as Factor);
        }
        maxFactor = Math.max(maxFactor, joint.values.length);
        {
            const scene = scenes(variable);
            yield {
                stepNumber: step,
                entities: scene.entities,
                edges: scene.edges,
                description: `Multiply ${involved.length} factor(s) into a table over {${joint.vars.join(", ")}} (${joint.values.length} entries).`,
                codeLineNumber: 5,
                layout: "point",
                meta: { variable, entries: joint.values.length },
            };
            step += 1;
        }

        // Sum out.
        const message = sumOut(joint, variable);
        {
            const scene = scenes(variable);
            yield {
                stepNumber: step,
                entities: scene.entities,
                edges: scene.edges,
                description: `Sum over the three genotypes of ${variable}: message over {${message.vars.join(", ") || "empty"}}.`,
                codeLineNumber: 6,
                layout: "point",
                meta: { variable, entries: message.values.length },
            };
            step += 1;
        }

        // Replace.
        for (const factor of involved) {
            const index = factors.indexOf(factor);
            if (index >= 0) factors.splice(index, 1);
        }
        factors.push(message);
        eliminated.add(variable);

        {
            const scene = scenes(variable);
            yield {
                stepNumber: step,
                entities: scene.entities,
                edges: scene.edges,
                description: `Replaced the gathered factors with the message; ${factors.length} factor(s) remain.`,
                codeLineNumber: 7,
                layout: "point",
                meta: { variable, factors: factors.length },
            };
            step += 1;
        }
    }

    // Multiply any remaining scalar factors.
    let likelihood = 1;
    for (const factor of factors) {
        for (const value of factor.values) likelihood *= value;
    }
    const logLikelihood = likelihood > 0 ? Math.log(likelihood) : -Infinity;

    {
        const scene = scenes(null);
        yield {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description: `Likelihood of the phenotypes = ${likelihood.toExponential(6)} (log ${logLikelihood.toFixed(6)}).`,
            codeLineNumber: 8,
            layout: "point",
            meta: {
                likelihood,
                logLikelihood: Number.isFinite(logLikelihood) ? logLikelihood : -1e9,
                maxFactor,
            },
        };
    }
}

/** The Elston-Stewart module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Elston-Stewart computes how likely the observed phenotypes are under a genetic model by peeling a pedigree from the youngest generation upward. Each person carries a small table indexed by genotype. Children are removed first, turning their information into a message for their parents; then parents are removed, and so on. The product of the remaining scalars is the likelihood.",
        invariants: [
            "Every factor is a function only of the genotypes listed in its scope.",
            "Multiplying and summing over an eliminated person preserves the total likelihood.",
            "A message summarizes exactly the information the removed subtree sends to its neighbors.",
            "The final product of scalar factors equals the summed probability of all genotype assignments.",
        ],
        correctness:
            "Variable elimination is exact for any factor graph. Multiplying all factors that mention a variable and summing it out computes the marginal contribution of that variable to the total sum. Since the operations are associative and distributive, the order of elimination does not change the final scalar, only the size of the intermediate tables. Peeling youngest-first keeps those tables small on a pedigree.",
        complexityRationale:
            "Eliminating a person multiplies factors over the union of their scopes. With induced width w the largest table has 3^w entries, and n eliminations cost O(n * 3^(w+1)) time. Memory is dominated by the largest table, O(3^w).",
        uses: [
            "Linkage and segregation analysis in genetics",
            "Risk prediction from family history",
            "Pedigree simulation and likelihood benchmarks",
        ],
        references: [
            "Elston and Stewart, A general model for the genetic analysis of pedigree data, Human Heredity 21 (1971)",
            "Lange, Mathematical and Statistical Methods for Genetic Analysis",
        ],
        workedExample:
            "For two unaffected parents and one affected child under a rare dominant allele, the child's penetrance is high only for the Aa or AA genotypes. Peeling the child sums those two cases into a message for each parent genotype, and peeling the parents multiplies in their priors. The final scalar is the probability of seeing exactly this family.",
    },
    id: "elston-stewart-pedigree",
    name: "Elston-Stewart Pedigree Peeling",
    category: "dynamic-programming",
    complexity: { time: "O(n·3ʷ)", space: "O(3ʷ)" },
    defaultInput: {
        people: DEFAULT_PEOPLE,
        alleleFrequency: DEFAULT_ALLELE_FREQUENCY,
        penetrance: DEFAULT_PENETRANCE,
    },
    visualType: "point",
    run,
    pseudocode: [
        "build a prior factor for every founder genotype",
        "build a transmission factor for every parent-child triple",
        "build a penetrance factor for every observed phenotype",
        "choose an elimination order: youngest generation first",
        "for each individual X in that order:",
        "  multiply all factors that mention X into one table",
        "  sum the table over X's three genotypes to form a message",
        "  replace those factors with the message",
        "answer: multiply the remaining scalars for the likelihood",
    ],
};

export default module;
