/**
 * cube-and-conquer.ts – Cube-and-Conquer SAT Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cube-and-conquer splits a Boolean formula into many partial assignments
 * (cubes) and then decides each cube with a complete solver. The cube phase is
 * a guided lookahead: it repeatedly picks the cube with the most open clauses
 * and branches on the variable that occurs most often in those clauses. The
 * conquer phase runs unit propagation and depth-first branching (DPLL) on each
 * leaf. Because the cubes partition every full assignment, the formula is
 * satisfiable exactly when one leaf yields a model.
 *
 * This is the same division of labor used by modern parallel SAT solvers: a
 * cheap heuristic cuts the space into independent jobs, and an expensive
 * complete search finishes each job.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · m) worst case for n variables and m clauses
 *   Space: O(2^n) for the cube tree and the DPLL recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one leaf cube, each column one variable.
 *   - A cell shows the cube's value for that variable: blank, 0, or 1.
 *   - The cube being split or solved is highlighted; a refuted cube turns red
 *     (error) and a cube with a model turns green (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Deterministic: ties in cube and variable choice go to the lowest index.
 *   - Complete: every full assignment belongs to exactly one leaf cube.
 *   - The split heuristic never changes the answer, only the work.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/** Stop splitting once this many leaf cubes exist. */
const MAX_CUBES = 6;

interface CnfInput {
    variables?: number;
    clauses?: number[][];
}

interface Cube {
    assignment: number[];
    key: string;
}

/** Read and validate the CNF, falling back to a small satisfiable formula. */
function normalize(input: unknown): { variables: number; clauses: number[][] } {
    const task = (input as CnfInput | null) ?? {};
    const fallbackClauses = [
        [1, 2],
        [-1, 3],
        [2, -3],
        [-2, -4],
        [3, 4],
        [1, -4],
    ];
    const rawClauses = Array.isArray(task.clauses) ? task.clauses : fallbackClauses;
    const requested =
        typeof task.variables === "number" && Number.isFinite(task.variables)
            ? task.variables
            : rawClauses.reduce(
                  (maximum, clause) =>
                      Array.isArray(clause)
                          ? Math.max(
                                maximum,
                                ...clause.map((literal) => Math.abs(Number(literal)) || 0),
                            )
                          : maximum,
                  1,
              );
    const bounded = Math.floor(requested);
    const variables = Math.max(2, Math.min(6, Number.isFinite(bounded) ? bounded : 2));
    const clauses = rawClauses
        .filter((clause) => Array.isArray(clause) && clause.length > 0)
        .map((clause) =>
            clause
                .map((literal) => Math.trunc(Number(literal)))
                .filter((literal) => literal !== 0 && Math.abs(literal) <= variables),
        )
        .filter((clause) => clause.length > 0);
    const fallback = fallbackClauses.filter((clause) =>
        clause.every((literal) => Math.abs(literal) <= variables),
    );
    return { variables, clauses: clauses.length > 0 ? clauses : fallback };
}

/** Count open clauses and detect a conflict under a partial assignment. */
function analyze(clauses: number[][], assignment: number[]): { open: number; conflict: boolean } {
    let open = 0;
    let conflict = false;
    for (const clause of clauses) {
        let satisfied = false;
        let unassigned = 0;
        for (const literal of clause) {
            const value = assignment[Math.abs(literal) - 1] ?? -1;
            if (value === -1) {
                unassigned += 1;
            } else if ((literal > 0 && value === 1) || (literal < 0 && value === 0)) {
                satisfied = true;
                break;
            }
        }
        if (!satisfied) {
            if (unassigned === 0) {
                conflict = true;
            } else {
                open += 1;
            }
        }
    }
    return { open, conflict };
}

/** Unit propagation plus depth-first branching; returns a full model or null. */
function dpll(clauses: number[][], assignment: number[]): number[] | null {
    const work = [...assignment];
    let changed = true;
    while (changed) {
        changed = false;
        for (const clause of clauses) {
            let satisfied = false;
            let unassigned = 0;
            let lastLiteral = 0;
            for (const literal of clause) {
                const value = work[Math.abs(literal) - 1] ?? -1;
                if (value === -1) {
                    unassigned += 1;
                    lastLiteral = literal;
                } else if ((literal > 0 && value === 1) || (literal < 0 && value === 0)) {
                    satisfied = true;
                    break;
                }
            }
            if (satisfied) {
                continue;
            }
            if (unassigned === 0) {
                return null;
            }
            if (unassigned === 1) {
                const index = Math.abs(lastLiteral) - 1;
                const value = lastLiteral > 0 ? 1 : 0;
                if (work[index] === -1) {
                    work[index] = value;
                    changed = true;
                }
            }
        }
    }

    const next = work.indexOf(-1);
    if (next === -1) {
        return work;
    }
    for (const value of [1, 0]) {
        const branch = [...work];
        branch[next] = value;
        const result = dpll(clauses, branch);
        if (result !== null) {
            return result;
        }
    }
    return null;
}

/** Grid cells for the leaf cubes, one row per cube and one column per variable. */
function makeCells(
    leaves: Cube[],
    variables: number,
    activeRow: number,
    status: Map<string, "solved" | "refuted">,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    leaves.forEach((cube, row) => {
        const rowStatus = status.get(cube.key);
        for (let variable = 0; variable < variables; variable += 1) {
            const value = cube.assignment[variable] ?? -1;
            let state: EntityState = "idle";
            if (rowStatus === "solved") {
                state = "sorted";
            } else if (rowStatus === "refuted") {
                state = "error";
            } else if (row === activeRow) {
                state = "comparing";
            }
            entities.push({
                id: `cube-${row}-var-${variable}`,
                type: "cell",
                label: value === -1 ? "·" : String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col: variable, variable: variable + 1, value },
            });
        }
    });
    return entities;
}

/** The cube-and-conquer generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { variables, clauses } = normalize(input);

    let step = 0;
    let splits = 0;
    let conquered = 0;
    let activeRow = 0;
    let sat = false;
    let model: number[] = [];
    const status = new Map<string, "solved" | "refuted">();
    const leaves: Cube[] = [{ assignment: new Array(variables).fill(-1), key: "start" }];

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(leaves, variables, activeRow, status),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            variables,
            clauses: clauses.length,
            cubes: leaves.length,
            splits,
            conquered,
            sat,
            model,
            ...extra,
        },
    });

    yield frame(
        0,
        `Read ${clauses.length} clause(s) over ${variables} variable(s); one empty cube covers everything.`,
    );

    // Cube phase: split the most constrained splittable leaf.
    while (leaves.length < MAX_CUBES) {
        let bestRow = -1;
        let bestOpen = -1;
        for (let row = 0; row < leaves.length; row += 1) {
            const cube = leaves[row] as Cube;
            const { open, conflict } = analyze(clauses, cube.assignment);
            if (conflict || open === 0 || !cube.assignment.includes(-1)) {
                continue;
            }
            if (open > bestOpen) {
                bestOpen = open;
                bestRow = row;
            }
        }
        if (bestRow === -1) {
            break;
        }

        activeRow = bestRow;
        const chosen = leaves[bestRow] as Cube;
        yield frame(1, `Picking cube ${bestRow} with ${bestOpen} open clause(s).`);

        const counts = new Array(variables).fill(0) as number[];
        for (const clause of clauses) {
            let satisfied = false;
            for (const literal of clause) {
                const value = chosen.assignment[Math.abs(literal) - 1] ?? -1;
                if ((literal > 0 && value === 1) || (literal < 0 && value === 0)) {
                    satisfied = true;
                    break;
                }
            }
            if (satisfied) {
                continue;
            }
            for (const literal of clause) {
                const index = Math.abs(literal) - 1;
                if ((chosen.assignment[index] ?? -1) === -1) {
                    counts[index] = (counts[index] ?? 0) + 1;
                }
            }
        }
        let variable = 0;
        for (let index = 1; index < variables; index += 1) {
            if ((counts[index] ?? 0) > (counts[variable] ?? 0)) {
                variable = index;
            }
        }
        yield frame(2, `Branching on variable ${variable + 1}, the most frequent in open clauses.`);

        const trueChild: Cube = {
            assignment: chosen.assignment.map((value, index) => (index === variable ? 1 : value)),
            key: "",
        };
        trueChild.key = trueChild.assignment.join("");
        const falseChild: Cube = {
            assignment: chosen.assignment.map((value, index) => (index === variable ? 0 : value)),
            key: "",
        };
        falseChild.key = falseChild.assignment.join("");
        leaves.splice(bestRow, 1, trueChild, falseChild);
        splits += 1;
        activeRow = bestRow;
        yield frame(
            3,
            `Split into ${leaves.length} cube(s) after fixing variable ${variable + 1}.`,
        );
    }

    // Conquer phase: decide each leaf completely.
    for (let row = 0; row < leaves.length; row += 1) {
        const cube = leaves[row] as Cube;
        if (status.has(cube.key)) {
            continue;
        }
        activeRow = row;
        yield frame(4, `Conquering cube ${row} with unit propagation and DPLL.`);
        conquered += 1;
        const result = dpll(clauses, cube.assignment);
        if (result !== null) {
            status.set(cube.key, "solved");
            sat = true;
            model = result;
            yield frame(5, `Cube ${row} yields a model – the formula is satisfiable.`);
            break;
        }
        status.set(cube.key, "refuted");
    }

    activeRow = -1;
    yield frame(
        6,
        sat
            ? `Done: satisfiable with model ${model.join("")}.`
            : "Done: every cube was refuted – the formula is unsatisfiable.",
    );
}

/** The Cube-and-Conquer module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of letting one solver decide a hard formula alone, cut the formula into partial assignments with a fast heuristic and hand each piece to a complete solver. The pieces cover every possible full assignment exactly once, so checking all of them is equivalent to checking the original formula, and the first piece that yields a model settles the answer.",
        invariants: [
            "The leaf cubes are disjoint and together cover every full assignment.",
            "A cube with a conflicting clause can never be extended to a model.",
            "A cube with every clause satisfied is already a model when completed.",
        ],
        correctness:
            "Splitting a cube on a variable replaces it with the two cubes that assign that variable true and false, so the union of the leaves is unchanged. When every leaf has been conquered, every full assignment has been tested by a complete DPLL procedure. Therefore a model returned by any leaf satisfies the formula, and if all leaves are refuted no assignment satisfies it.",
        complexityRationale:
            "There are 2^n full assignments for n variables and each DPLL check scans at most m clauses per node, giving O(2^n · m) worst-case time. The cube leaves and the recursion hold O(2^n) assignments in the worst case. Cube splitting does not change the bound; it redistributes the work and shortens the average leaf search.",
        uses: [
            "Parallel SAT solving on clusters",
            "Portfolio solvers that divide a hard instance into independent jobs",
            "Teaching the difference between a splitting heuristic and a complete search",
        ],
        references: [
            "M. Heule, O. Kullmann, S. Wieringa, and A. Biere, Cube and Conquer: Guiding CDCL SAT Solvers by Lookaheads, HVC 2011",
            "A. Biere, M. Heule, H. van Maaren, and T. Walsh (eds.), Handbook of Satisfiability, IOS Press, 2009",
            "M. Davis, G. Logemann, and D. Loveland, A Machine Program for Theorem-Proving, Communications of the ACM, 1962",
        ],
        workedExample:
            "For the four-variable formula with clauses (1∨2), (¬1∨3), (2∨¬3), (¬2∨¬4), (3∨4), (1∨¬4), the cube phase branches on the most frequent variable and produces a handful of partial assignments. Assigning 1 = true, 2 = true, 3 = true leaves (¬2∨¬4) and (1∨¬4) open, so DPLL sets 4 = false by unit propagation and every clause is satisfied: the model is 1110.",
    },
    id: "cube-and-conquer",
    name: "Cube-and-Conquer SAT Search",
    category: "searching",
    complexity: { time: "O(2^n · m)", space: "O(2^n)" },
    defaultInput: {
        variables: 4,
        clauses: [
            [1, 2],
            [-1, 3],
            [2, -3],
            [-2, -4],
            [3, 4],
            [1, -4],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the CNF formula and start with one empty cube",
        "while a splittable cube remains and the cube budget is not spent: pick the cube with the most open clauses",
        "choose the unassigned variable that appears most often in those clauses",
        "split the cube on that variable into a true branch and a false branch",
        "for each leaf cube: propagate units and branch with DPLL on the remaining formula",
        "if a leaf yields a model: report the formula satisfiable",
        "done: stop at the first model, or report unsatisfiable when every cube is refuted",
    ],
};

export default module;
