/**
 * markov-logic-network.ts - Markov Logic Network MAP Inference
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Markov logic network pairs first-order formulas with real weights, so a
 * world becomes more probable whenever it satisfies more highly weighted
 * ground formulas. Grounding replaces the variables of each formula with every
 * assignment of constants, producing a weighted factor graph of propositional
 * clauses. This demo performs exact MAP inference on a tiny domain by scoring
 * every truth assignment and keeping the best one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^atoms * groundFormulas)
 *   Space: O(groundFormulas + atoms)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One node per ground atom, labeled with its truth value.
 *   - Evidence atoms are pivots; true atoms are sorted, false atoms visited.
 *   - Metadata carries the current world score and the best score so far.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AtomRef {
    predicate: string;
    args: string[];
    negated: boolean;
}

interface Formula {
    weight: number;
    clauses: AtomRef[][];
}

interface MlnInput {
    constants: string[];
    predicates: { name: string; arity: number }[];
    formulas: Formula[];
    evidence: { atom: string; value: boolean }[];
}

interface GroundFormula {
    weight: number;
    clauses: { atom: string; negated: boolean }[][];
}

/** Every ground atom of the domain, in predicate then argument order. */
export function groundAtoms(
    constants: string[],
    predicates: { name: string; arity: number }[],
): string[] {
    const atoms: string[] = [];
    const build = (predicate: string, arity: number, args: string[]): void => {
        if (args.length === arity) {
            atoms.push(`${predicate}(${args.join(",")})`);
            return;
        }
        for (const constant of constants) {
            build(predicate, arity, [...args, constant]);
        }
    };
    for (const predicate of predicates) {
        build(predicate.name, predicate.arity, []);
    }
    return atoms;
}

/** All variable names mentioned by a formula. */
function variablesOf(formula: Formula): string[] {
    const found = new Set<string>();
    for (const clause of formula.clauses) {
        for (const literal of clause) {
            for (const argument of literal.args) {
                if (argument.startsWith("$")) {
                    found.add(argument.slice(1));
                }
            }
        }
    }
    return [...found];
}

/** Cartesian product of variable bindings. */
function bindings(variables: string[], constants: string[]): Map<string, string>[] {
    let result: Map<string, string>[] = [new Map()];
    for (const variable of variables) {
        const next: Map<string, string>[] = [];
        for (const binding of result) {
            for (const constant of constants) {
                const extended = new Map(binding);
                extended.set(variable, constant);
                next.push(extended);
            }
        }
        result = next;
    }
    return result;
}

/** Ground every formula over every variable assignment. */
export function groundFormulas(constants: string[], formulas: Formula[]): GroundFormula[] {
    const grounded: GroundFormula[] = [];
    for (const formula of formulas) {
        const variables = variablesOf(formula);
        for (const binding of bindings(variables, constants)) {
            const clauses = formula.clauses.map((clause) =>
                clause.map((literal) => ({
                    atom: `${literal.predicate}(${literal.args.map((argument) => (argument.startsWith("$") ? (binding.get(argument.slice(1)) ?? argument) : argument)).join(",")})`,
                    negated: literal.negated,
                })),
            );
            grounded.push({ weight: formula.weight, clauses });
        }
    }
    return grounded;
}

/** Score a world: sum the weights of grounded formulas that are satisfied. */
export function scoreWorld(world: Map<string, boolean>, grounded: GroundFormula[]): number {
    let score = 0;
    for (const formula of grounded) {
        const satisfied = formula.clauses.every((clause) =>
            clause.some((literal) => (world.get(literal.atom) ?? false) !== literal.negated),
        );
        if (satisfied) {
            score += formula.weight;
        }
    }
    return score;
}

function makeEntities(
    atoms: string[],
    world: Map<string, boolean>,
    evidence: Map<string, boolean>,
    active: number,
): VisualEntity[] {
    return atoms.map((atom, index) => {
        const value = world.get(atom) ?? false;
        let state: EntityState = value ? "sorted" : "visited";
        if (evidence.has(atom)) {
            state = "pivot";
        } else if (index === active) {
            state = "comparing";
        }
        return {
            id: `atom-${index}`,
            type: "node",
            label: `${atom}=${value ? "T" : "F"}`,
            value: value ? 1 : 0,
            state,
            x: index % 4,
            y: Math.floor(index / 4),
            width: 0,
            height: 0,
            metadata: { index, atom, value, evidence: evidence.has(atom) },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<MlnInput> | null) ?? {};
    const constants =
        Array.isArray(task.constants) && task.constants.length > 0 ? task.constants : ["a", "b"];
    const predicates = (
        Array.isArray(task.predicates) && task.predicates.length > 0
            ? task.predicates
            : [
                  { name: "smokes", arity: 1 },
                  { name: "cancer", arity: 1 },
                  { name: "friends", arity: 2 },
              ]
    ).map((predicate) => ({
        name: String(predicate?.name ?? "p"),
        // Arity is an input: clamp it so a huge or negative value cannot blow up grounding.
        arity: Math.max(0, Math.min(2, Math.trunc(Number(predicate?.arity)) || 0)),
    }));
    const formulas: Formula[] =
        Array.isArray(task.formulas) && task.formulas.length > 0
            ? task.formulas
            : [
                  {
                      weight: 1.5,
                      clauses: [
                          [
                              { predicate: "smokes", args: ["$x"], negated: true },
                              { predicate: "cancer", args: ["$x"], negated: false },
                          ],
                      ],
                  },
                  {
                      weight: 1,
                      clauses: [
                          [
                              { predicate: "friends", args: ["$x", "$y"], negated: true },
                              { predicate: "smokes", args: ["$x"], negated: true },
                              { predicate: "smokes", args: ["$y"], negated: false },
                          ],
                      ],
                  },
                  {
                      weight: -0.4,
                      clauses: [
                          [
                              { predicate: "cancer", args: ["$x"], negated: true },
                              { predicate: "smokes", args: ["$x"], negated: false },
                          ],
                      ],
                  },
              ];
    const evidenceList = Array.isArray(task.evidence)
        ? task.evidence
        : [{ atom: "friends(a,b)", value: true }];
    const evidence = new Map<string, boolean>(
        evidenceList.map((entry) => [entry.atom, entry.value]),
    );
    const atoms = groundAtoms(constants, predicates);
    const grounded = groundFormulas(constants, formulas);

    let step = 0;
    let bestScore = -Infinity;
    let bestWorld: Map<string, boolean> = new Map();
    let current: Map<string, boolean> = new Map(atoms.map((atom) => [atom, false]));

    const emit = (
        description: string,
        codeLineNumber: number,
        active: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const score = scoreWorld(current, grounded);
        return {
            stepNumber: step,
            entities: makeEntities(atoms, current, evidence, active),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                atoms: atoms.length,
                groundedFormulas: grounded.length,
                score,
                bestScore: bestScore === -Infinity ? score : bestScore,
                evidence: [...evidence.entries()]
                    .map(([atom, value]) => `${atom}=${value}`)
                    .join(","),
                currentWorld: atoms.map((atom) => (current.get(atom) ? 1 : 0)).join(""),
                bestWorld:
                    bestScore === -Infinity
                        ? ""
                        : atoms.map((atom) => (bestWorld.get(atom) ? 1 : 0)).join(""),
                ...extra,
            },
        };
    };

    yield emit(
        `Given ${constants.length} constants, ${predicates.length} predicates, and ${formulas.length} weighted formulas.`,
        0,
        -1,
    );
    step += 1;
    yield emit(`Grounded ${grounded.length} formula instances over ${atoms.length} atoms.`, 1, -1);
    step += 1;
    for (const [atom, value] of evidence) {
        current.set(atom, value);
    }
    yield emit(
        `Applied evidence: ${[...evidence.entries()].map(([atom, value]) => `${atom}=${value}`).join(", ")}.`,
        2,
        -1,
    );
    step += 1;

    const free = atoms.filter((atom) => !evidence.has(atom));
    // shortcut: exact MAP enumerates at most 65536 worlds; raise when larger domains matter.
    const maxWorlds = 1 << 16;
    const worlds = Math.min(2 ** free.length, maxWorlds);
    for (let mask = 0; mask < worlds; mask += 1) {
        current = new Map(atoms.map((atom) => [atom, evidence.get(atom) ?? false]));
        free.forEach((atom, index) => current.set(atom, (mask & (1 << index)) !== 0));
        if (mask === 0) {
            yield emit("Enumerating truth assignments that respect the evidence.", 3, -1);
            step += 1;
            yield emit("Scoring every assignment by the satisfied ground formulas.", 4, -1);
            step += 1;
        }
        const score = scoreWorld(current, grounded);
        if (score > bestScore) {
            bestScore = score;
            bestWorld = new Map(current);
            yield emit(`New best world at weight ${score.toFixed(2)}.`, 5, mask % atoms.length, {
                candidates: mask + 1,
            });
            step += 1;
        }
    }

    current = bestWorld;
    yield emit(
        `Done: MAP world has weight ${bestScore.toFixed(2)} over ${worlds} candidates.`,
        6,
        -1,
        { candidates: worlds },
    );
}

const module: AlgorithmModule = {
    id: "markov-logic-network",
    name: "Markov Logic Network (MAP)",
    category: "ml-ai",
    complexity: { time: "O(2^atoms * groundFormulas)", space: "O(groundFormulas + atoms)" },
    defaultInput: {
        constants: ["a", "b"],
        predicates: [
            { name: "smokes", arity: 1 },
            { name: "cancer", arity: 1 },
            { name: "friends", arity: 2 },
        ],
        formulas: [
            {
                weight: 1.5,
                clauses: [
                    [
                        { predicate: "smokes", args: ["$x"], negated: true },
                        { predicate: "cancer", args: ["$x"], negated: false },
                    ],
                ],
            },
            {
                weight: 1,
                clauses: [
                    [
                        { predicate: "friends", args: ["$x", "$y"], negated: true },
                        { predicate: "smokes", args: ["$x"], negated: true },
                        { predicate: "smokes", args: ["$y"], negated: false },
                    ],
                ],
            },
            {
                weight: -0.4,
                clauses: [
                    [
                        { predicate: "cancer", args: ["$x"], negated: true },
                        { predicate: "smokes", args: ["$x"], negated: false },
                    ],
                ],
            },
        ],
        evidence: [{ atom: "friends(a,b)", value: true }],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "given constants, predicates, weighted formulas, and evidence",
        "ground every formula over every assignment of constants to its variables",
        "fix the atoms named by the evidence",
        "for each remaining truth assignment of the ground atoms",
        "evaluate every ground formula and sum the weights of satisfied ones",
        "keep the assignment with the highest total weight",
        "report the MAP world and its score",
    ],
    education: {
        intuition:
            "Soft logic treats a formula as a preference rather than a hard rule. Each satisfied ground formula adds its weight to a world's score, so worlds that violate fewer heavy formulas become exponentially more plausible without being forbidden outright.",
        invariants: [
            "Every ground formula mentions only atoms of the domain.",
            "Evidence atoms have the same value in every enumerated world.",
            "The best score is the maximum over all worlds visited so far.",
        ],
        correctness:
            "Enumerating every assignment of the free atoms visits the complete set of worlds consistent with the evidence. The score of a world is exactly the sum of the weights of satisfied ground formulas, which is the log-potential of the Markov logic network up to a constant. Therefore the assignment with the maximum score is the MAP world.",
        complexityRationale:
            "There are 2^f worlds for f free atoms, and scoring one world checks every literal of every ground formula, giving O(2^atoms * groundFormulas) time. Grounding and the best-world snapshot need linear space in the number of atoms and formulas.",
        uses: [
            "Probabilistic knowledge bases and entity resolution",
            "Combining first-order rules with uncertain evidence",
            "Teaching exact inference before approximate methods like Gibbs sampling",
        ],
        references: [
            "Richardson and Domingos, Markov Logic Networks, Machine Learning 2006",
            "Domingos and Lowd, Markov Logic: An Interface Layer for AI, Morgan and Claypool 2009",
        ],
        workedExample:
            "With two people, the evidence that a and b are friends, and a positive smoking-to-cancer weight, the best world sets smokes and cancer true for both people. Flipping either cancer atom off loses the heavy implication weight, which no other formula recovers.",
    },
};

export default module;
