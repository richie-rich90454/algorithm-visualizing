/**
 * pedigree-inbreeding-coefficient.ts - Inbreeding and Kinship on a Pedigree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A pedigree lists individuals with their father and mother. The kinship
 * coefficient phi(i, j) is the probability that a random allele drawn from i
 * and one drawn from j are identical by descent. The inbreeding coefficient
 * F(i) is the kinship of i's two parents: the chance that i's two alleles at a
 * locus are identical by descent.
 *
 * The tabular method fills the symmetric kinship matrix in an order where
 * every parent comes before its child. For each individual i it computes
 *
 *   phi(i, i) = 0.5 * (1 + phi(father(i), mother(i)))
 *   phi(i, j) = 0.5 * (phi(father(i), j) + phi(mother(i), j))   for earlier j
 *
 * with a missing parent contributing zero. Founders have phi = 0.5 with
 * themselves and zero kinship with unrelated founders.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) - one row of n entries per individual
 *   Space: O(n^2) for the kinship matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The individual whose row is being filled is YELLOW (comparing).
 *   - Individuals already processed are GREEN (sorted).
 *   - Unprocessed individuals are GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - phi is symmetric and phi(i, i) >= 0.5 for everyone.
 *   - A child of unrelated parents has inbreeding coefficient zero.
 *   - Mating two siblings gives their child an inbreeding coefficient of 0.25.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeTreeNodes } from "./tree-util";

interface Individual {
    id: string;
    father?: string | null;
    mother?: string | null;
}

type Task = { individuals?: Individual[] };

const DEFAULT_INDIVIDUALS: Individual[] = [
    { id: "A" },
    { id: "B" },
    { id: "C", father: "A", mother: "B" },
    { id: "D" },
    { id: "E", father: "C", mother: "D" },
    { id: "F", father: "C", mother: "D" },
    { id: "G", father: "E", mother: "F" },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const individuals = task.individuals ?? DEFAULT_INDIVIDUALS;
    const ids = individuals.map((person) => person.id);
    const idSet = new Set(ids);
    const fatherOf = new Map<string, string | null>();
    const motherOf = new Map<string, string | null>();
    for (const person of individuals) {
        fatherOf.set(person.id, person.father && idSet.has(person.father) ? person.father : null);
        motherOf.set(person.id, person.mother && idSet.has(person.mother) ? person.mother : null);
    }

    // Parents before children.
    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
        if (seen.has(id)) {
            return;
        }
        seen.add(id);
        for (const parent of [fatherOf.get(id) ?? null, motherOf.get(id) ?? null]) {
            if (parent) {
                visit(parent);
            }
        }
        order.push(id);
    };
    for (const id of ids) {
        visit(id);
    }

    const phi = new Map<string, Map<string, number>>();
    for (const id of ids) {
        phi.set(id, new Map<string, number>());
    }
    const getPhi = (a: string, b: string): number => {
        if (a === b) {
            return phi.get(a)?.get(a) ?? 0;
        }
        return phi.get(a)?.get(b) ?? phi.get(b)?.get(a) ?? 0;
    };
    const setPhi = (a: string, b: string, value: number): void => {
        phi.get(a)?.set(b, value);
        phi.get(b)?.set(a, value);
    };

    const processed = new Set<string>();
    const inbreeding = new Map<string, number>();
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        hot: string | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const parentMap = new Map<string, string | null>();
        const edges: VisualEdge[] = [];
        for (const id of ids) {
            const father = fatherOf.get(id) ?? null;
            const mother = motherOf.get(id) ?? null;
            parentMap.set(id, father ?? mother ?? null);
            if (father) {
                edges.push({
                    id: `edge-${father}-${id}`,
                    sourceId: `node-${father}`,
                    targetId: `node-${id}`,
                    label: "father",
                    state: hot === id ? "active" : "idle",
                    directed: true,
                });
            }
            if (mother) {
                edges.push({
                    id: `edge-m-${mother}-${id}`,
                    sourceId: `node-${mother}`,
                    targetId: `node-${id}`,
                    label: "mother",
                    state: hot === id ? "active" : "idle",
                    directed: true,
                });
            }
        }
        return {
            stepNumber: step,
            entities: makeTreeNodes(parentMap, ids).map((entity) => {
                const id = entity.id.replace("node-", "");
                const state: EntityState =
                    hot === id ? "comparing" : processed.has(id) ? "sorted" : "unvisited";
                return { ...entity, state };
            }),
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: { individuals: ids.length, processed: processed.size, ...extra },
        };
    };

    yield snapshot(`Read ${ids.length} individual(s) with father and mother links.`, 0, null, {
        ids: ids.join(","),
    });
    step += 1;

    yield snapshot(`Order individuals so every parent precedes its child: [${order.join(", ")}].`, 1, null, {
        order: order.join(","),
    });
    step += 1;

    if (ids.length === 0) {
        yield snapshot("The pedigree is empty.", 7, null, { inbreeding: [], kinship: [] });
        return;
    }

    for (const id of order) {
        const father = fatherOf.get(id) ?? null;
        const mother = motherOf.get(id) ?? null;
        yield snapshot(`Fill the row of ${id}.`, 2, id, { individual: id });
        step += 1;

        const parentKinship = father && mother ? getPhi(father, mother) : 0;
        const diagonal = 0.5 * (1 + parentKinship);
        setPhi(id, id, diagonal);
        yield snapshot(
            `phi(${id}, ${id}) = 0.5 * (1 + phi(${father ?? "-"}, ${mother ?? "-"})) = ${diagonal.toFixed(4)}.`,
            3,
            id,
            { individual: id, diagonal },
        );
        step += 1;

        inbreeding.set(id, parentKinship);
        yield snapshot(`Inbreeding F(${id}) = ${parentKinship.toFixed(4)}.`, 4, id, {
            individual: id,
            inbreeding: parentKinship,
        });
        step += 1;

        const rowIndex = order.indexOf(id);
        for (const other of order.slice(0, rowIndex)) {
            const value = 0.5 * ((father ? getPhi(father, other) : 0) + (mother ? getPhi(mother, other) : 0));
            setPhi(id, other, value);
        }
        yield snapshot(`Compute phi(${id}, j) for the ${rowIndex} earlier individual(s).`, 5, id, {
            individual: id,
            rowIndex,
        });
        step += 1;

        processed.add(id);
        yield snapshot(`Store the row symmetrically: ${ids.map((other) => `${other}=${getPhi(id, other).toFixed(3)}`).join(", ")}.`, 6, id, {
            individual: id,
        });
        step += 1;
    }

    const kinship = ids.map((row) => ids.map((col) => getPhi(row, col)));
    const inbreedingList = ids.map((id) => inbreeding.get(id) ?? 0);
    yield snapshot(
        `Done: inbreeding [${ids.map((id) => `${id}=${(inbreeding.get(id) ?? 0).toFixed(3)}`).join(", ")}].`,
        7,
        null,
        { ids: ids.join(","), inbreeding: inbreedingList, kinship },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two alleles are identical by descent when they trace back to the same ancestral copy. For an individual, that happens exactly when its father and mother share an ancestor, so the inbreeding coefficient is the kinship of the parents. Kinship itself is inherited: half of the kinship with the father plus half with the mother.",
        invariants: [
            "Every parent is processed before its child, so its row is already known.",
            "The kinship matrix stays symmetric.",
            "A founder has self-kinship 0.5 and no kinship with unrelated founders.",
        ],
        correctness:
            "The recurrence is the probability definition expanded over the two alleles a parent passes on: an allele from i comes from its father or mother with probability one half each, which gives phi(i, j) = 0.5 (phi(father(i), j) + phi(mother(i), j)). For i = j the two alleles of i are the same with probability 0.5 and otherwise come from distinct parents, giving 0.5 (1 + phi(father(i), mother(i))). Processing in topological order makes every right-hand side known, and induction over that order proves each stored entry equals the true identity-by-descent probability.",
        complexityRationale:
            "Filling the matrix takes one row of n entries for each of n individuals, and each entry is a constant-time recurrence, so the total is O(n^2). The matrix itself has n^2 entries.",
        uses: [
            "Estimating inbreeding depression in conservation breeding",
            "Computing relationship matrices for genomic prediction",
            "Advising captive and livestock mating plans",
        ],
        references: [
            "Wright, Coefficients of inbreeding and relationship, American Naturalist, 1922",
            "Malécot, Les mathématiques de l'hérédité, Masson, 1948",
            "Emik and Terrill, Systematic procedures for calculating inbreeding coefficients, Journal of Heredity, 1949",
        ],
        workedExample:
            "With founders A, B, D and C = A × B, E = F = C × D, the siblings E and F have kinship 0.25. Their child G therefore has inbreeding coefficient 0.25 and self-kinship 0.625.",
    },
    id: "pedigree-inbreeding-coefficient",
    name: "Pedigree Inbreeding Coefficient",
    category: "tree",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: { individuals: DEFAULT_INDIVIDUALS },
    visualType: "tree",
    run,
    pseudocode: [
        "read the individuals and their father and mother links",
        "order the individuals so every parent precedes its child",
        "for each individual i in that order, handle its diagonal entry",
        "phi(i, i) = 0.5 * (1 + phi(father(i), mother(i)))",
        "the inbreeding coefficient F(i) is phi(father(i), mother(i))",
        "for each earlier j, phi(i, j) = 0.5 * (phi(father(i), j) + phi(mother(i), j))",
        "store the row symmetrically in the kinship matrix",
        "done: report the kinship matrix and inbreeding coefficients",
    ],
};

export default module;
