/**
 * moser-tardos-local-lemma.ts - Moser-Tardos Algorithmic Local Lemma
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Lovasz Local Lemma guarantees that a set of bad events, each of small
 * probability and depending on only a few others, can all be avoided. The
 * Moser-Tardos algorithm turns that proof into a procedure: assign every
 * variable at random, find a violated constraint, and resample only the
 * variables in its scope. Under the local lemma condition the expected
 * number of resamples is small, so the process terminates with a satisfying
 * assignment.
 *
 * Here each constraint is a scope of variables that must not all be equal,
 * which is the classic "all-equal" bad event. The default instance is a ring
 * of overlapping triples over a three-value domain.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * n) expected resamples times the cost of scanning constraints
 *   Space: O(n + m) for the assignment and the constraint list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The scope of the violated constraint being resampled is YELLOW (comparing).
 *   - Variables satisfying every constraint are GREEN (sorted).
 *   - A variable just resampled is CYAN (path).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface Constraint {
    id: string;
    scope: string[];
}

type Task = {
    variables?: string[];
    domain?: string[];
    constraints?: Array<{ id?: string; scope?: string[] }>;
    seed?: number;
};

const DEFAULT_VARIABLES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_DOMAIN = ["0", "1", "2"];
const DEFAULT_CONSTRAINTS: Constraint[] = [
    { id: "c0", scope: ["A", "B", "C"] },
    { id: "c1", scope: ["B", "C", "D"] },
    { id: "c2", scope: ["C", "D", "E"] },
    { id: "c3", scope: ["D", "E", "F"] },
    { id: "c4", scope: ["E", "F", "A"] },
    { id: "c5", scope: ["F", "A", "B"] },
];

/** A tiny deterministic linear congruential generator. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function normalize(raw: unknown): {
    variables: string[];
    domain: string[];
    constraints: Constraint[];
    seed: number;
} {
    const task = (raw as Task | null) ?? {};
    const rawVariables = Array.isArray(task.variables)
        ? task.variables.filter((x) => typeof x === "string")
        : [];
    const variables = rawVariables.length > 0 ? [...new Set(rawVariables)] : DEFAULT_VARIABLES;
    const rawDomain = Array.isArray(task.domain)
        ? task.domain.filter((x) => typeof x === "string")
        : [];
    const domain = rawDomain.length > 0 ? rawDomain : DEFAULT_DOMAIN;
    const known = new Set(variables);
    const constraints: Constraint[] = [];
    if (Array.isArray(task.constraints)) {
        for (const item of task.constraints) {
            const scope = [
                ...new Set(
                    Array.isArray(item?.scope) ? item.scope.filter((x) => known.has(x)) : [],
                ),
            ];
            if (scope.length >= 2) {
                constraints.push({
                    id: typeof item?.id === "string" ? item.id : `c${constraints.length}`,
                    scope,
                });
            }
        }
    } else {
        constraints.push(...DEFAULT_CONSTRAINTS);
    }
    return {
        variables,
        domain,
        constraints,
        seed: typeof task.seed === "number" ? task.seed : 6,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { variables, domain, constraints, seed } = normalize(input);
    const random = makeRandom(seed);
    const nodes = makeGraphNodes(variables);
    const assignment = new Map<string, string>();

    const pick = (values: string[]): string =>
        values[Math.floor(random() * values.length)] ?? values[0] ?? "";

    let step = 0;
    const snapshot = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const label = node.id.slice("node-".length);
            node.label = `${label}=${assignment.get(label) ?? "?"}`;
            node.state = states.get(label) ?? "idle";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: [],
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                variables: [...variables],
                assignment: variables.map((v) => `${v}=${assignment.get(v) ?? "?"}`),
                domainSize: domain.length,
                constraintCount: constraints.length,
                seed,
                ...extra,
            },
        };
    };

    yield snapshot(
        new Map(),
        `Moser-Tardos on ${variables.length} variables and ${constraints.length} constraints.`,
        0,
    );
    step += 1;

    for (const variable of variables) {
        assignment.set(variable, pick(domain));
    }
    yield snapshot(new Map(), "Assign every variable a random value.", 1);
    step += 1;

    const violated = (): Constraint[] =>
        constraints.filter((constraint) => {
            const first = assignment.get(constraint.scope[0] ?? "");
            return constraint.scope.every((variable) => assignment.get(variable) === first);
        });

    let resamples = 0;
    // shortcut: cap the resamples, raise it only if a bigger instance stalls.
    const cap = 1500;

    while (resamples < cap) {
        const bad = violated();
        yield snapshot(
            new Map(
                bad.flatMap((constraint) =>
                    constraint.scope.map((v): [string, EntityState] => [v, "comparing"]),
                ),
            ),
            `Scan: ${bad.length} violated constraint(s).`,
            2,
            { violated: bad.map((constraint) => constraint.id), resamples },
        );
        step += 1;

        if (bad.length === 0) {
            yield snapshot(
                new Map(variables.map((variable): [string, EntityState] => [variable, "sorted"])),
                "No constraint is violated, so the assignment is satisfying.",
                3,
                { resamples, satisfied: true },
            );
            step += 1;
            break;
        }

        const chosen = bad[Math.floor(random() * bad.length)] ?? bad[0];
        if (!chosen) break;
        for (const variable of chosen.scope) {
            assignment.set(variable, pick(domain));
        }
        resamples += 1;

        yield snapshot(
            new Map(chosen.scope.map((variable): [string, EntityState] => [variable, "path"])),
            `Resample scope of ${chosen.id}: [${chosen.scope.join(", ")}].`,
            4,
            { chosen: chosen.id, resamples },
        );
        step += 1;

        yield snapshot(new Map(), "Repeat the scan after the resample.", 5, {
            resamples,
        });
        step += 1;
    }

    const finalBad = violated();
    const finalStates = new Map<string, EntityState>();
    for (const variable of variables) {
        finalStates.set(variable, finalBad.length === 0 ? "sorted" : "error");
    }
    yield snapshot(
        finalStates,
        finalBad.length === 0
            ? `Done: satisfying assignment after ${resamples} resample(s).`
            : `Stopped at the cap with ${finalBad.length} violated constraint(s).`,
        6,
        {
            resamples,
            satisfied: finalBad.length === 0,
            violated: finalBad.map((constraint) => constraint.id),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of solving the constraints, just keep fixing the one that is broken. Each resample only touches the variables of that constraint, and the local lemma condition makes the expected number of fixes small. The process stops when a scan finds nothing violated.",
        invariants: [
            "Only variables in the chosen violated constraint change.",
            "Each resample keeps the assignment uniform over the domain.",
            "The resample counter strictly increases on every iteration.",
        ],
        correctness:
            "Moser and Tardos show that when e p (d+1) <= 1 for bad-event probability p and dependency degree d, the expected number of resamples is at most m/d, so the algorithm terminates with probability one. At termination no constraint is violated, which is exactly the satisfying assignment.",
        complexityRationale:
            "One scan costs O(m * s) for scope size s, and the expected number of resamples is linear in m under the local lemma condition, so the expected time is O(m^2 s) in this simple implementation. Storing the assignment and constraints takes O(n + m) space.",
        uses: [
            "Randomized constraint solving when dependencies are sparse",
            "Graph coloring with many colors",
            "Satisfiability and packet routing proofs turned into algorithms",
        ],
        references: [
            "Moser and Tardos, A constructive proof of the general Lovasz Local Lemma, Journal of the ACM, 2010",
            "Erdos and Lovasz, Problems and results on 3-chromatic hypergraphs and some related questions, 1975",
        ],
        workedExample:
            "On a ring of six triples over {0,1,2}, suppose the initial assignment makes the first triple all 1. Resampling those three variables gives a fresh triple; the scan repeats until every overlapping triple contains at least two different values.",
    },
    id: "moser-tardos-local-lemma",
    name: "Moser-Tardos Local Lemma",
    category: "graph",
    complexity: { time: "O(m^2 s) expected", space: "O(n + m)" },
    defaultInput: {
        variables: DEFAULT_VARIABLES,
        domain: DEFAULT_DOMAIN,
        constraints: DEFAULT_CONSTRAINTS,
        seed: 6,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the variables, their common domain, and the constraints",
        "assign every variable a value uniformly at random",
        "scan the constraints for one whose scope is all equal",
        "if none is violated, stop with a satisfying assignment",
        "pick a violated constraint and resample every variable in its scope",
        "repeat, since the local lemma bounds the expected number of resamples",
        "done: report the satisfying assignment and the resample count",
    ],
};

export default module;
