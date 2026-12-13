/**
 * set-of-support-resolution.ts – Set-of-Support Resolution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Set-of-support resolution restricts the resolution rule so that at least
 * one parent of every resolvent comes from a designated support set S, which
 * starts as the negated goal. Clauses outside S are only used as the other
 * parent. When the rest of the formula is satisfiable, this restriction is
 * refutation-complete: if the whole formula is unsatisfiable, the empty
 * clause is eventually derived without ever resolving two clauses that both
 * lie outside the support. The strategy is the classic way to focus a theorem
 * prover on the goal instead of blindly combining every pair of axioms.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(4^m) worst case for m clauses – each resolution can add a clause
 *          and there are at most 3^n distinct clauses over n variables
 *   Space: O(3^n) to store the support set and the resolvents
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The support seed is PINK (highlight) from the start.
 *   - The two parents being resolved are YELLOW (comparing).
 *   - A new resolvent turns GREEN (sorted) when it joins S.
 *   - The empty clause is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound for any support set.
 *   - Refutation-complete when the non-support clauses are satisfiable.
 *   - A poor support set can leave the search stuck; a good one can shorten
 *     the proof dramatically.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Clause = number[];

const DEFAULT_CLAUSES: Clause[] = [
    [1, 2],
    [-1, 3],
    [-2, 3],
    [-3],
];
const DEFAULT_SUPPORT: Clause[] = [[-3]];

function clauseKey(clause: Clause): string {
    return [...clause].sort((a, b) => a - b).join(",");
}

function normalize(value: unknown): Clause[] | null {
    if (!Array.isArray(value)) return null;
    const result: Clause[] = [];
    for (const entry of value) {
        if (!Array.isArray(entry)) return null;
        const clause: Clause = [];
        for (const literal of entry) {
            if (typeof literal !== "number" || !Number.isInteger(literal) || literal === 0) return null;
            clause.push(literal);
        }
        result.push(clause);
    }
    return result;
}

function literalName(variable: number): string {
    return variable >= 1 && variable <= 26 ? String.fromCharCode(64 + variable) : `x${variable}`;
}

function clauseText(clause: Clause): string {
    if (clause.length === 0) return "□";
    return clause
        .map((literal) => `${literal < 0 ? "¬" : ""}${literalName(Math.abs(literal))}`)
        .join(" ∨ ");
}

function resolve(a: Clause, b: Clause, literal: number): Clause | null {
    const merged = new Set<number>();
    for (const entry of a) if (entry !== literal) merged.add(entry);
    for (const entry of b) if (entry !== -literal) merged.add(entry);
    for (const entry of merged) if (merged.has(-entry)) return null;
    return [...merged].sort((x, y) => x - y);
}

function makeBars(
    clauses: Clause[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return clauses.map((clause, index) => ({
        id: `clause-${index}`,
        type: "bar" as const,
        label: clauseText(clause),
        value: clause.length,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, size: clause.length },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { clauses?: unknown; support?: unknown } | null) ?? {};
    const clauses = normalize(task.clauses) ?? DEFAULT_CLAUSES;
    const support = normalize(task.support) ?? DEFAULT_SUPPORT;

    const display: Clause[] = [...clauses];
    const seen = new Set(display.map(clauseKey));
    for (const seed of support) {
        if (!seen.has(clauseKey(seed))) {
            seen.add(clauseKey(seed));
            display.push(seed);
        }
    }
    const sos: Clause[] = support.map((clause) => [...clause]);
    const queue: Clause[] = [...sos];
    let empty: Clause | null = sos.find((clause) => clause.length === 0) ?? null;
    let resolutions = 0;
    let step = 0;

    const indexOf = (target: Clause): number => {
        const key = clauseKey(target);
        return display.findIndex((clause) => clauseKey(clause) === key);
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(display, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            supportSize: sos.length,
            resolutions,
            refuted: empty !== null,
            emptyClause: empty !== null,
            ...extra,
        },
    });

    const seedStates = new Map<number, EntityState>();
    for (const seed of support) {
        const index = indexOf(seed);
        if (index >= 0) seedStates.set(index, "highlight");
    }
    yield frame(
        `Start with ${clauses.length} clause(s); the support set holds ${clauseText(support[0] ?? [])} and its friends.`,
        0,
        seedStates,
    );
    step += 1;

    while (queue.length > 0 && empty === null) {
        const current = queue.shift() as Clause;
        yield frame(
            `Loop: S has ${sos.length} clause(s) and no empty clause yet; processing ${clauseText(current)}.`,
            1,
            new Map([[indexOf(current), "comparing"]]),
        );
        step += 1;

        const poolMap = new Map<string, Clause>();
        for (const clause of [...clauses, ...sos]) poolMap.set(clauseKey(clause), clause);
        const pool = [...poolMap.values()];
        for (const other of pool) {
            if (clauseKey(other) === clauseKey(current)) continue;
            for (const literal of current) {
                if (!other.includes(-literal)) continue;
                const pairStates = new Map<number, EntityState>([
                    [indexOf(current), "comparing"],
                    [indexOf(other), "highlight"],
                ]);
                yield frame(
                    `Pairing ${clauseText(current)} with ${clauseText(other)} on ${literalName(Math.abs(literal))}.`,
                    2,
                    pairStates,
                );
                step += 1;

                const resolvent = resolve(current, other, literal);
                if (!resolvent) {
                    yield frame(
                        `Resolving on ${literalName(Math.abs(literal))} leaves both polarities, so the resolvent is a tautology and is discarded.`,
                        3,
                        pairStates,
                    );
                    step += 1;
                    continue;
                }
                yield frame(
                    `Resolving on ${literalName(Math.abs(literal))} gives ${clauseText(resolvent)}.`,
                    3,
                    pairStates,
                );
                step += 1;

                const key = clauseKey(resolvent);
                if (seen.has(key)) {
                    yield frame(
                        `${clauseText(resolvent)} is already known, so this pair adds nothing new to S.`,
                        4,
                        pairStates,
                    );
                    step += 1;
                    continue;
                }

                seen.add(key);
                sos.push(resolvent);
                queue.push(resolvent);
                display.push(resolvent);
                resolutions += 1;
                yield frame(
                    `Adding ${clauseText(resolvent)} to the support set S.`,
                    4,
                    new Map([[indexOf(resolvent), "sorted"]]),
                    { resolvent: clauseText(resolvent) },
                );
                step += 1;

                if (resolvent.length === 0) {
                    empty = resolvent;
                    yield frame(
                        "The empty clause is derived, so the clause set is unsatisfiable.",
                        5,
                        new Map([[indexOf(resolvent), "error"]]),
                    );
                    step += 1;
                    break;
                }
            }
            if (empty !== null) break;
        }
    }

    const finalStates = new Map<number, EntityState>();
    if (empty !== null) finalStates.set(indexOf(empty), "error");
    yield frame(
        empty !== null
            ? `Done: refutation found after ${resolutions} resolution(s).`
            : `Done: no refutation after ${resolutions} resolution(s); the support set is exhausted.`,
        6,
        finalStates,
    );
}

/** The Set-of-Support Resolution module, registered with the engine. */
const module: AlgorithmModule = {
    id: "set-of-support-resolution",
    name: "Set-of-Support Resolution",
    category: "searching",
    complexity: { time: "O(4^m) worst case", space: "O(3^n)" },
    defaultInput: { clauses: DEFAULT_CLAUSES, support: DEFAULT_SUPPORT },
    visualType: "array",
    run,
    pseudocode: [
        "start: clause set F and support set S (the goal clauses)",
        "while S has no empty clause: continue the search loop",
        "pick C from S and D from F ∪ S",
        "resolve C and D on a complementary literal, if one exists",
        "if the resolvent is new and not a tautology, add it to S",
        "if the empty clause is derived, report unsatisfiable",
        "done: report the refutation or the exhausted support set",
    ],
    education: {
        intuition:
            "A resolution prover can waste enormous effort combining axioms with each other. Set-of-support forces every new clause to descend from the goal: one parent must live in the support set, which starts as the negated theorem. The axioms may still be used, but only to help a goal-derived clause along, so the search stays pointed at the thing being proved.",
        invariants: [
            "Every clause added to S has at least one parent in S.",
            "S always contains the negated goal clauses.",
            "Resolution is sound, so every derived clause is implied by the original set.",
        ],
        correctness:
            "Each resolvent is a logical consequence of its two parents, so adding it never changes satisfiability and the empty clause can only appear from an unsatisfiable set. For completeness, suppose F is unsatisfiable and F minus S is satisfiable. Any resolution refutation of F can be rearranged into a set-of-support refutation by taking the first clause in a proof that is not in S and resolving it with its S-descendant, which is exactly the restriction this strategy enforces.",
        complexityRationale:
            "There are at most 3^n distinct non-tautological clauses over n variables, and each clause can be resolved against every other clause, so a naive implementation is bounded by O(4^m) work for m input clauses. The support set and the seen-set need O(3^n) space in the worst case. Practical provers add indexing and subsumption to cut this dramatically.",
        uses: [
            "Goal-directed theorem proving",
            "Answering queries over a logical knowledge base",
            "Explaining why a set of constraints is inconsistent",
        ],
        references: [
            "Wos, Robinson, and Carson, Efficiency and Completeness of the Set of Support Strategy in Theorem Proving, Journal of the ACM, 1965",
            "Robinson, A Machine-Oriented Logic Based on the Resolution Principle, Journal of the ACM, 1965",
            "Chang and Lee, Symbolic Logic and Mechanical Theorem Proving",
        ],
        workedExample:
            "With F = {A ∨ B, ¬A ∨ C, ¬B ∨ C, ¬C} and S = {¬C}, resolve ¬C with ¬A ∨ C to get ¬A, and with ¬B ∨ C to get ¬B. Then ¬A resolves with A ∨ B to give B, and B resolves with ¬B to give the empty clause, proving F unsatisfiable.",
    },
};

export default module;
