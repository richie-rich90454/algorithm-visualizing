/**
 * blocked-clause-elimination.ts – Blocked Clause Elimination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Blocked clause elimination (BCE) simplifies a CNF formula by deleting
 * clauses that cannot change its satisfiability. A clause C is *blocked* by
 * one of its literals l when every clause D that contains ¬l resolves with C
 * on l into a tautology. Deleting a blocked clause preserves satisfiability:
 * any model of the remaining formula can be extended to C by setting l to
 * satisfy C, because no remaining clause containing ¬l is broken by that
 * choice. Repeating the deletion until no blocked clause remains gives a
 * smaller, equisatisfiable formula.
 *
 * BCE is a standard preprocessing step in SAT solvers and in the study of
 * resolution proof complexity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m²·k²) worst – each blocked test scans clauses and literals
 *   Space: O(m·k) – the clause list plus the removed flags
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The clause under inspection is YELLOW (comparing).
 *   - A blocked clause flashes RED (swapped) when it is removed.
 *   - Removed clauses stay visible but greyed out (visited).
 *   - The surviving formula ends GREEN (sorted); a fixpoint is PINK.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equisatisfiable by construction, but it can change the number of models.
 *   - Every deletion is justified by one blocking literal.
 *   - The order of deletions affects how much is removed, not the correctness.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_CLAUSES: number[][] = [
    [-1, 2],
    [-2, 3],
    [-3, 1],
    [4, 1],
    [4, 2],
];

/** Keep integer, nonzero literals and drop duplicates inside a clause. */
function normalizeClause(clause: number[]): number[] {
    const seen = new Set<number>();
    const out: number[] = [];
    for (const literal of clause) {
        if (
            typeof literal === "number" &&
            Number.isInteger(literal) &&
            literal !== 0 &&
            !seen.has(literal)
        ) {
            seen.add(literal);
            out.push(literal);
        }
    }
    return out;
}

function readClauses(input: unknown): number[][] {
    if (Array.isArray(input)) {
        const clauses = (input as unknown[])
            .filter((clause): clause is number[] => Array.isArray(clause))
            .map((clause) => normalizeClause(clause))
            .filter((clause) => clause.length > 0);
        if (clauses.length > 0) return clauses;
    }
    return DEFAULT_CLAUSES.map((clause) => [...clause]);
}

/** True when the literal set contains both x and ¬x for some x. */
function isTautology(literals: Set<number>): boolean {
    for (const literal of literals) {
        if (literals.has(-literal)) return true;
    }
    return false;
}

/**
 * Test whether clause `index` is blocked by `literal`.
 *
 * @param clauses All clauses, including removed ones.
 * @param active Which clause indices still belong to the formula.
 * @param index The clause under test.
 * @param literal The candidate blocking literal.
 */
function isBlocked(
    clauses: number[][],
    active: Set<number>,
    index: number,
    literal: number,
): boolean {
    const clause = clauses[index] as number[];
    const rest = clause.filter((value) => value !== literal);
    for (let other = 0; other < clauses.length; other += 1) {
        if (other === index || !active.has(other)) continue;
        const candidate = clauses[other] as number[];
        if (!candidate.includes(-literal)) continue;
        const resolvent = new Set<number>(rest);
        for (const value of candidate) {
            if (value !== -literal) resolvent.add(value);
        }
        if (!isTautology(resolvent)) return false;
    }
    return true;
}

function makeCells(
    clauses: number[][],
    removed: Set<number>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return clauses.map((clause, index) => ({
        id: `clause-${index}`,
        type: "cell" as const,
        label: `(${clause.join(" ∨ ")})`,
        value: clause.length,
        state: removed.has(index) ? "visited" : (states.get(index) ?? "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, inFormula: !removed.has(index) },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const clauses = readClauses(input);
    const active = new Set<number>(clauses.map((_, index) => index));
    const removed = new Set<number>();
    let step = 0;
    let blocked = 0;

    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(clauses, removed, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { remaining: active.size, removed: removed.size, blocked, ...extra },
    });

    yield frame(0, `Start with ${clauses.length} clauses; scan for a blocked clause.`);

    let changed = true;
    while (changed) {
        changed = false;
        yield frame(1, `New scan over ${active.size} clause(s) that remain in the formula.`);

        for (const index of [...active].sort((a, b) => a - b)) {
            const clause = clauses[index] as number[];
            yield frame(
                2,
                `Inspect clause ${index} = (${clause.join(" ∨ ")}).`,
                new Map([[index, "comparing"]]),
            );

            for (const literal of clause) {
                if (!isBlocked(clauses, active, index, literal)) continue;

                blocked += 1;
                yield frame(
                    3,
                    `Clause ${index} is blocked by ${literal}: every clause with ${-literal} resolves to a tautology.`,
                    new Map([[index, "swapped"]]),
                    { clause: index, literal },
                );

                active.delete(index);
                removed.add(index);
                changed = true;
                yield frame(
                    4,
                    `Remove clause ${index}; the formula is still equisatisfiable. Restart the scan.`,
                    new Map([[index, "visited"]]),
                    { clause: index, literal },
                );
                break;
            }
            if (changed) break;
        }
    }

    const doneStates = new Map<number, EntityState>(
        [...active].map((index) => [index, "sorted"] as [number, EntityState]),
    );
    yield frame(
        5,
        `Done: no blocked clause remains. Kept ${active.size} clause(s), removed ${removed.size}.`,
        doneStates,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A clause is safe to delete when one of its literals never needs to be falsified in the rest of the formula. Flip that literal to satisfy the deleted clause: any clause that could have complained contains the opposite literal, and every such clause resolves with the deleted one into a tautology, so it is satisfied anyway. Delete and repeat.",
        invariants: [
            "The current formula is satisfiable exactly when the original formula is.",
            "Every removed clause was blocked by one literal at the moment of removal.",
            "Clauses only leave the formula; none are added or rewritten.",
        ],
        correctness:
            "Suppose C is blocked by l and F' = F \\ {C}. If F' has a model M, set l to true (if it was false) and leave every other literal alone. C is satisfied. Any clause D of F' that becomes false must contain ¬l; but the resolvent of C and D on l was a tautology, so D contains a literal complementary to one in C \\ {l}, and that literal is unchanged, so D was already satisfied. Hence M extends to a model of F. The converse is immediate because F' is a subset of F.",
        complexityRationale:
            "A blocked test for one literal scans every clause and compares literal sets, which costs O(m·k) with m clauses of size at most k. Each clause tries at most k literals, and at most m clauses are removed with at most m+1 scans, so the worst case is O(m²·k²). The clause list and removed set use O(m·k) space.",
        uses: [
            "SAT preprocessing before DPLL or CDCL search",
            "Simplifying CNF encodings of circuits and planning",
            "Studying resolution proof complexity and its limits",
        ],
        references: [
            "Järvisalo, Biere, and Heule, Blocked Clause Elimination, TACAS 2010",
            "Kullmann, On a Generalization of Extended Resolution, Discrete Applied Mathematics, 1999",
        ],
        workedExample:
            "With clauses (-1 ∨ 2), (-2 ∨ 3), (-3 ∨ 1), (4 ∨ 1), (4 ∨ 2), literal 4 has no opposite, so (4 ∨ 1) is blocked by 4 and is removed; then (4 ∨ 2) is blocked by 4 and is removed. The remaining three-clause cycle has no blocked clause, so the scan stops.",
    },
    id: "blocked-clause-elimination",
    name: "Blocked Clause Elimination",
    category: "searching",
    complexity: { time: "O(m²·k²)", space: "O(m·k)" },
    defaultInput: DEFAULT_CLAUSES.map((clause) => [...clause]),
    visualType: "grid",
    run,
    pseudocode: [
        "start with the CNF formula F and removed ← empty",
        "repeat the scan while the last pass removed at least one clause",
        "for each clause C in F and each literal l in C:",
        "  if every clause D containing ¬l resolves with C on l into a tautology, C is blocked",
        "  remove C from F and restart the scan from the first clause",
        "done: no blocked clause remains; F is equisatisfiable with the input",
    ],
};

export default module;
