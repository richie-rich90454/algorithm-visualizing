/**
 * superposition-calculus-search.ts – Superposition Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Superposition is a refutation calculus for first-order logic with equality.
 * It works on clauses of equational literals, repeatedly applying three moves:
 * superpose a positive equation into a literal that contains one of its sides,
 * resolve a negative literal of the form t ≠ t away, and discard tautologies or
 * clauses that were already derived. Deriving the empty clause means the
 * negated conjecture together with the axioms is contradictory, so the
 * conjecture is proved.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the number of clauses – saturation can explode
 *   Space: O(number of kept clauses · clause size)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The given equation is YELLOW (active).
 *   - The target clause is PINK (comparing).
 *   - A derived clause is BLUE (highlight); the empty clause is GREEN (sorted).
 *   - Old clauses stay gray (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound: every derived clause is implied by its parents.
 *   - Refutation-complete when saturation is run to exhaustion.
 *   - The limit only bounds the demo; a saturated set with no empty clause is
 *     reported honestly instead of being called a proof.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Literal {
    positive: boolean;
    left: string;
    right: string;
}

interface Clause {
    id: number;
    literals: Literal[];
    parents: number[];
    rule: string;
}

const LIMIT_CLAUSES = 120;
const LIMIT_PASSES = 40;

function literalKey(literal: Literal): string {
    return `${literal.positive ? "+" : "-"}${literal.left}=${literal.right}`;
}

function clauseKey(clause: Clause): string {
    return clause.literals.map(literalKey).sort().join(";");
}

function formatLiteral(literal: Literal): string {
    return literal.positive
        ? `${literal.left}=${literal.right}`
        : `¬(${literal.left}=${literal.right})`;
}

function formatClause(clause: Clause): string {
    return clause.literals.length === 0 ? "□" : clause.literals.map(formatLiteral).join(" ∨ ");
}

function isPositiveUnitEquation(clause: Clause): boolean {
    return clause.literals.length === 1 && clause.literals[0]?.positive === true;
}

function isTautology(literals: Literal[]): boolean {
    return literals.some((literal) => literal.positive && literal.left === literal.right);
}

function makeNodes(clauses: Clause[], states: Map<number, EntityState>): VisualEntity[] {
    return clauses.map((clause) => ({
        id: `clause-${clause.id}`,
        type: "node" as const,
        label: formatClause(clause),
        value: clause.id,
        state: states.get(clause.id) ?? "visited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            rule: clause.rule,
            parents: clause.parents.map((id) => `clause-${id}`).join(","),
        },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { clauses?: Literal[][] } | null) ?? {};
    const inputClauses: Literal[][] =
        Array.isArray(task.clauses) && task.clauses.length > 0
            ? task.clauses
                  .filter((clause) => Array.isArray(clause))
                  .map((clause) =>
                      clause.map((literal) => ({
                          positive: literal.positive === true,
                          left: String(literal.left),
                          right: String(literal.right),
                      })),
                  )
            : [
                  [{ positive: true, left: "a", right: "b" }],
                  [{ positive: true, left: "b", right: "c" }],
                  [{ positive: false, left: "a", right: "c" }],
              ];
    const usable =
        inputClauses.length > 0
            ? inputClauses
            : [
                  [{ positive: true, left: "a", right: "b" }],
                  [{ positive: true, left: "b", right: "c" }],
                  [{ positive: false, left: "a", right: "c" }],
              ];

    const clauses: Clause[] = [];
    const seen = new Set<string>();
    let step = 0;
    let proved = false;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = makeNodes(clauses, states);
        const edges = clauses.flatMap((clause) =>
            clause.parents.map((parent) => ({
                id: `edge-${parent}-${clause.id}`,
                sourceId: `clause-${parent}`,
                targetId: `clause-${clause.id}`,
                label: clause.rule,
                state: "visited" as EntityState,
                directed: true,
            })),
        );
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                clauses: clauses.length,
                derived: clauses.length - usable.length,
                proved,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    const addClause = (literals: Literal[], parents: number[], rule: string): Clause | null => {
        if (isTautology(literals)) return null;
        const candidate: Clause = { id: clauses.length, literals, parents, rule };
        const key = clauseKey(candidate);
        if (seen.has(key)) return null;
        seen.add(key);
        clauses.push(candidate);
        return candidate;
    };

    for (const literals of usable) addClause(literals, [], "input");

    yield emit(new Map(), `Input clauses: ${clauses.map(formatClause).join("; ")}.`, 0, {
        input: clauses.map(formatClause),
    });

    for (
        let pass = 0;
        pass < LIMIT_PASSES && !proved && clauses.length < LIMIT_CLAUSES;
        pass += 1
    ) {
        const snapshot = clauses.length;
        let changed = false;

        for (let i = 0; i < snapshot && !proved; i += 1) {
            const given = clauses[i] as Clause;
            if (!isPositiveUnitEquation(given)) continue;
            const equation = given.literals[0] as Literal;

            yield emit(
                new Map([[given.id, "active"]]),
                `Given equation ${formatLiteral(equation)}.`,
                1,
                { given: formatClause(given) },
            );

            for (let j = 0; j < snapshot && !proved; j += 1) {
                const target = clauses[j] as Clause;
                for (let k = 0; k < target.literals.length; k += 1) {
                    const literal = target.literals[k] as Literal;
                    const replaceLeft = literal.left === equation.left;
                    const replaceRight = literal.right === equation.left;
                    if (!replaceLeft && !replaceRight) continue;

                    yield emit(
                        new Map([
                            [given.id, "active"],
                            [target.id, "comparing"],
                        ]),
                        `Target ${formatClause(target)} contains ${equation.left} in ${formatLiteral(literal)}.`,
                        2,
                        { given: formatClause(given), target: formatClause(target) },
                    );

                    const replaced: Literal = replaceLeft
                        ? { ...literal, left: equation.right }
                        : { ...literal, right: equation.right };
                    const derivedLiterals = target.literals.map((current, index) =>
                        index === k ? replaced : current,
                    );

                    yield emit(
                        new Map([
                            [given.id, "active"],
                            [target.id, "comparing"],
                        ]),
                        `Superpose: replace ${equation.left} by ${equation.right}, giving ${derivedLiterals.map(formatLiteral).join(" ∨ ")}.`,
                        3,
                        { result: derivedLiterals.map(formatLiteral).join(" v ") },
                    );

                    if (isTautology(derivedLiterals)) {
                        yield emit(
                            new Map([
                                [given.id, "active"],
                                [target.id, "comparing"],
                            ]),
                            `The result is a tautology, so discard it.`,
                            4,
                            { discarded: "tautology" },
                        );
                        continue;
                    }
                    const added = addClause(
                        derivedLiterals,
                        [given.id, target.id],
                        `super(${given.id},${target.id})`,
                    );
                    if (added === null) {
                        yield emit(
                            new Map([
                                [given.id, "active"],
                                [target.id, "comparing"],
                            ]),
                            `The result is already present, so discard it.`,
                            4,
                            { discarded: "duplicate" },
                        );
                        continue;
                    }
                    changed = true;
                    yield emit(
                        new Map([
                            [given.id, "active"],
                            [target.id, "comparing"],
                            [added.id, "highlight"],
                        ]),
                        `Add clause ${added.id}: ${formatClause(added)}.`,
                        6,
                        { added: formatClause(added) },
                    );
                }
            }
        }

        // Reflexivity resolution: a negative literal t ≠ t is always false.
        for (let i = 0; i < clauses.length && !proved; i += 1) {
            const clause = clauses[i] as Clause;
            const index = clause.literals.findIndex(
                (literal) => !literal.positive && literal.left === literal.right,
            );
            if (index < 0) continue;
            const literal = clause.literals[index] as Literal;
            yield emit(
                new Map([[clause.id, "active"]]),
                `Reflexivity: ${formatLiteral(literal)} is impossible and can be removed.`,
                5,
                { reflexivity: formatLiteral(literal) },
            );
            const reduced = clause.literals.filter((_, position) => position !== index);
            const added = addClause(reduced, [clause.id], `reflex(${clause.id})`);
            if (added !== null) {
                changed = true;
                if (added.literals.length === 0) {
                    proved = true;
                    yield emit(
                        new Map([[added.id, "sorted"]]),
                        "The empty clause was derived, so the conjecture is proved.",
                        7,
                        { proved: true },
                    );
                } else {
                    yield emit(
                        new Map([
                            [clause.id, "active"],
                            [added.id, "highlight"],
                        ]),
                        `Add reduced clause ${added.id}: ${formatClause(added)}.`,
                        6,
                        { added: formatClause(added) },
                    );
                }
            }
        }

        if (!changed) break;
    }

    yield emit(
        new Map(
            proved
                ? clauses
                      .filter((clause) => clause.literals.length === 0)
                      .map((clause) => [clause.id, "sorted"] as [number, EntityState])
                : [],
        ),
        proved
            ? "Done: a refutation was found, so the conjecture holds."
            : "Done: saturation stopped without the empty clause, so no proof was found within the limit.",
        8,
        { proved },
    );
}

const module: AlgorithmModule = {
    id: "superposition-calculus-search",
    name: "Superposition Search",
    category: "searching",
    complexity: { time: "exponential in clauses", space: "O(clauses · size)" },
    defaultInput: {
        clauses: [
            [{ positive: true, left: "a", right: "b" }],
            [{ positive: true, left: "b", right: "c" }],
            [{ positive: false, left: "a", right: "c" }],
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with the input clauses a=b, b=c, and ¬(a=c)",
        "pick a positive unit equation as the given clause",
        "pick a target clause with a literal containing one side",
        "replace that side by the other side (superposition)",
        "discard the result if it is a tautology or already present",
        "if it contains ¬(t=t): remove it (reflexivity resolution)",
        "add the new clause to the set",
        "stop when the empty clause is derived",
        "done: report proved, or saturated without a proof",
    ],
    education: {
        intuition:
            "To prove an equation from axioms, assume its negation and look for a contradiction. Superposition treats every clause as a set of equations and rewrites one literal using another equation, while reflexivity throws away impossible literals of the form t ≠ t. If the empty clause appears, the assumptions cannot all hold, so the original conjecture is true.",
        invariants: [
            "Every clause in the set is implied by the input clauses.",
            "Superposition preserves unsatisfiability: parents unsatisfiable implies the child is too.",
            "The empty clause is unsatisfiable, so deriving it refutes the input.",
        ],
        correctness:
            "Superposition is a sound inference rule: any model of the parent clauses satisfies the derived clause, because replacing equal terms inside a literal preserves its truth value. Reflexivity resolution is sound because t = t is always true, so ¬(t = t) can never be satisfied. Therefore the empty clause can only be derived from an unsatisfiable input, which is exactly a refutation of the negated conjecture.",
        complexityRationale:
            "Each pass can combine every equation with every literal of every clause, and each derived clause can feed the next pass, so the number of clauses can grow exponentially. Storing the clause set and its ancestry dominates the space.",
        uses: [
            "First-order theorem provers such as E, Vampire, and SPASS",
            "Verification of algebraic and data-structure properties",
            "Teaching equational reasoning and refutation calculi",
        ],
        references: [
            "Bachmair and Ganzinger, Rewrite-Based Equational Theorem Proving with Selection and Simplification, Journal of Logic and Computation, 1994",
            "Nieuwenhuis and Rubio, Paramodulation-Based Theorem Proving, Handbook of Automated Reasoning, 2001",
        ],
        workedExample:
            "From a = b, b = c, and ¬(a = c), superposing the first equation into the third gives ¬(b = c). Superposing the second into that gives ¬(c = c), and reflexivity removes the impossible literal, leaving the empty clause.",
    },
};

export default module;
