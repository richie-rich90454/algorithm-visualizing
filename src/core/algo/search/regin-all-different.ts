/**
 * regin-all-different.ts – Régin's All-Different Filtering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The all-different constraint says that a set of variables must take
 * pairwise distinct values. Régin's algorithm enforces generalized arc
 * consistency on it in polynomial time. It first finds a maximum matching
 * between variables and values. If a variable stays unmatched, no solution
 * exists. Otherwise it orients matched edges value → variable and unmatched
 * edges variable → value, then uses strongly connected components and
 * reachability from unmatched values to decide which edges belong to *some*
 * maximum matching. Values that belong to none are removed from their
 * variable's domain.
 *
 * This is the standard explanation used by constraint solvers: a value is
 * supported exactly when it can be part of a matching that covers every
 * variable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V·E) matching plus O((V+D)³) transitive closure on tiny inputs
 *   Space: O(V·D) – the bipartite adjacency and reachability tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Variables and values are nodes; an allowed pair is an edge.
 *   - Matched edges are PINK (path); a checked variable is YELLOW (comparing).
 *   - Values on an alternating path are BLUE (visited); free values are PINK.
 *   - Pruned values flash RED (error); the final domains turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Enforces full arc consistency for one constraint, unlike simple bounds.
 *   - The matching existence test is also a complete consistency test here.
 *   - The pruning rule is exact: no supported value is ever removed.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_DOMAINS: Record<string, number[]> = {
    X: [1, 2],
    Y: [1, 2],
    Z: [1, 2, 3],
};

/** Read integer domains, deduplicate, and sort each one. */
function readDomains(input: unknown): Map<string, number[]> {
    const task = (input as { domains?: Record<string, number[]> } | null) ?? {};
    const source = task.domains ?? DEFAULT_DOMAINS;
    const domains = new Map<string, number[]>();
    for (const name of Object.keys(source)) {
        const raw = source[name];
        if (!Array.isArray(raw)) continue;
        const values = [
            ...new Set(raw.filter((value) => typeof value === "number" && Number.isInteger(value))),
        ].sort((a, b) => a - b);
        domains.set(name, values);
    }
    if (domains.size === 0) {
        for (const [name, values] of Object.entries(DEFAULT_DOMAINS))
            domains.set(name, [...values]);
    }
    return domains;
}

function makeNodes(
    domains: Map<string, number[]>,
    values: number[],
    freeValues: Set<number>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const nodes: VisualEntity[] = [];
    for (const [name, domain] of domains) {
        nodes.push({
            id: `var-${name}`,
            type: "node" as const,
            label: `${name}:{${domain.join(",")}}`,
            value: name,
            state: states.get(`var-${name}`) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "variable", domain: domain.join(","), size: domain.length },
        });
    }
    for (const value of values) {
        nodes.push({
            id: `val-${value}`,
            type: "node" as const,
            label: freeValues.has(value) ? `${value} (free)` : String(value),
            value,
            state: states.get(`val-${value}`) ?? (freeValues.has(value) ? "visited" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                kind: "value",
                value,
                free: freeValues.has(value),
            },
        });
    }
    return nodes;
}

function makeEdges(
    domains: Map<string, number[]>,
    matchVar: Map<string, number>,
    states: Map<string, EntityState> = new Map(),
): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (const [name, domain] of domains) {
        for (const value of domain) {
            const id = `edge-${name}-${value}`;
            const matched = matchVar.get(name) === value;
            edges.push({
                id,
                sourceId: `var-${name}`,
                targetId: `val-${value}`,
                label: matched ? "match" : "",
                state: states.get(id) ?? (matched ? "path" : "idle"),
                directed: false,
            });
        }
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const domains = readDomains(input);
    const variables = [...domains.keys()];
    const values = [...new Set(variables.flatMap((name) => domains.get(name) ?? []))].sort(
        (a, b) => a - b,
    );

    const matchVar = new Map<string, number>();
    const matchVal = new Map<number, string>();
    const freeValues = new Set<number>();
    let step = 0;
    let pruned = 0;

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        edgeStates: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(domains, values, freeValues, states),
        edges: makeEdges(domains, matchVar, edgeStates),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            variables: variables.length,
            values: values.length,
            matched: matchVar.size,
            pruned,
            ...extra,
        },
    });

    yield frame(0, `All-different over ${variables.length} variables and ${values.length} values.`);

    // Kuhn's augmenting-path matching, one variable at a time.
    const augment = (variable: string, seen: Set<number>): boolean => {
        for (const value of domains.get(variable) ?? []) {
            if (seen.has(value)) continue;
            seen.add(value);
            const owner = matchVal.get(value);
            if (owner === undefined || augment(owner, seen)) {
                matchVar.set(variable, value);
                matchVal.set(value, variable);
                return true;
            }
        }
        return false;
    };

    let failedVariable: string | null = null;
    for (const variable of variables) {
        const ok = augment(variable, new Set());
        if (!ok) {
            failedVariable = variable;
            break;
        }
        yield frame(
            1,
            `Augmenting path matched ${variable}; the matching now covers ${matchVar.size} variable(s).`,
            new Map([[`var-${variable}`, "comparing"]]),
        );
    }

    if (failedVariable !== null) {
        yield frame(
            2,
            `No augmenting path exists for ${failedVariable}: the all-different constraint is inconsistent.`,
            new Map([[`var-${failedVariable}`, "error"]]),
            new Map(),
            { consistent: false },
        );
        yield frame(
            7,
            "Done: an emptied domain proves there is no solution.",
            new Map(),
            new Map(),
            {
                consistent: false,
            },
        );
        return;
    }

    yield frame(
        2,
        `Every variable is matched (${matchVar.size} of ${variables.length}); a solution exists.`,
        new Map(),
        new Map(),
        { consistent: true },
    );

    // Orient the bipartite graph: matched value → variable, otherwise variable → value.
    const nodes = [...variables.map((name) => `v:${name}`), ...values.map((value) => `w:${value}`)];
    const nodeIndex = new Map(nodes.map((node, index) => [node, index]));
    const reach = nodes.map(() => nodes.map(() => false));
    nodes.forEach((_, index) => {
        reach[index]![index] = true;
    });

    const arcs: Array<[string, string]> = [];
    for (const [name, domain] of domains) {
        for (const value of domain) {
            if (matchVar.get(name) === value) {
                arcs.push([`w:${value}`, `v:${name}`]);
                reach[nodeIndex.get(`w:${value}`)!]![nodeIndex.get(`v:${name}`)!] = true;
            } else {
                arcs.push([`v:${name}`, `w:${value}`]);
                reach[nodeIndex.get(`v:${name}`)!]![nodeIndex.get(`w:${value}`)!] = true;
            }
        }
    }

    for (const value of values) {
        if (!matchVal.has(value)) freeValues.add(value);
    }

    yield frame(
        3,
        `Oriented ${arcs.length} edges: ${matchVar.size} matched value→variable, ${arcs.length - matchVar.size} unmatched variable→value.`,
    );

    // Transitive closure gives SCC membership and reachability to a free value.
    for (let k = 0; k < nodes.length; k += 1) {
        for (let i = 0; i < nodes.length; i += 1) {
            if (!reach[i]![k]) continue;
            for (let j = 0; j < nodes.length; j += 1) {
                if (reach[k]![j]) reach[i]![j] = true;
            }
        }
    }

    const canReachFree = new Map<string, boolean>();
    for (const node of nodes) {
        const from = nodeIndex.get(node) as number;
        canReachFree.set(
            node,
            [...freeValues].some((value) => reach[from]![nodeIndex.get(`w:${value}`)!]),
        );
    }

    const inNontrivialScc = new Set<string>();
    for (const a of nodes) {
        for (const b of nodes) {
            if (
                a !== b &&
                reach[nodeIndex.get(a)!]![nodeIndex.get(b)!] &&
                reach[nodeIndex.get(b)!]![nodeIndex.get(a)!]
            ) {
                inNontrivialScc.add(a);
                inNontrivialScc.add(b);
            }
        }
    }

    const sccStates = new Map<string, EntityState>();
    for (const node of inNontrivialScc) {
        const [kind, name] = node.split(":");
        sccStates.set(`${kind === "v" ? "var" : "val"}-${name}`, "highlight");
    }
    for (const value of freeValues) sccStates.set(`val-${value}`, "pivot");

    yield frame(
        4,
        freeValues.size > 0
            ? `SCCs computed; ${freeValues.size} free value(s) seed the alternating-path reachability.`
            : "SCCs computed; every value is matched, so only cycles can support extra edges.",
        sccStates,
    );

    // Classify every edge and prune the unsupported values.
    const edgeStates = new Map<string, EntityState>();
    const removable: Array<[string, number]> = [];
    for (const [name, domain] of domains) {
        for (const value of domain) {
            const id = `edge-${name}-${value}`;
            const matched = matchVar.get(name) === value;
            const sameScc =
                reach[nodeIndex.get(`v:${name}`)!]![nodeIndex.get(`w:${value}`)!] &&
                reach[nodeIndex.get(`w:${value}`)!]![nodeIndex.get(`v:${name}`)!];
            const reachesFree = canReachFree.get(`w:${value}`) === true;
            if (matched || sameScc || reachesFree) {
                edgeStates.set(id, matched ? "path" : sameScc ? "highlight" : "visited");
            } else {
                edgeStates.set(id, "error");
                removable.push([name, value]);
            }
        }
    }

    yield frame(
        5,
        `Support test: keep matched edges, edges inside an SCC, and values that reach a free value; ${removable.length} edge(s) fail.`,
        new Map(),
        edgeStates,
    );

    for (const [name, value] of removable) {
        const domain = domains.get(name) as number[];
        domains.set(
            name,
            domain.filter((item) => item !== value),
        );
        pruned += 1;
        yield frame(
            6,
            `Prune ${value} from ${name}: no maximum matching can use that edge.`,
            new Map([
                [`var-${name}`, "comparing"],
                [`val-${value}`, "swapped"],
            ]),
            new Map([[`edge-${name}-${value}`, "error"]]),
            { variable: name, value },
        );
    }

    const doneStates = new Map<string, EntityState>();
    for (const name of variables) doneStates.set(`var-${name}`, "sorted");
    for (const value of values) doneStates.set(`val-${value}`, "sorted");
    yield frame(
        7,
        `Done: ${variables.map((name) => `${name}={${(domains.get(name) ?? []).join(",")}}`).join(" ")} after pruning ${pruned} value(s).`,
        doneStates,
        new Map(),
        { consistent: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A value is useful for a variable only when some full assignment can use it. For all-different, a full assignment is a matching that covers every variable, so the question becomes: which edges of the bipartite graph belong to some maximum matching? A matching plus alternating paths answers that exactly.",
        invariants: [
            "The matching always covers every variable after the consistency test.",
            "A value is pruned only when no maximum matching contains its edge.",
            "Every remaining value still has a supporting maximum matching.",
        ],
        correctness:
            "An edge (x,v) belongs to some maximum matching exactly when it is matched, or it lies on an alternating cycle, or an alternating path from v reaches a free value. Orienting matched edges value→variable and unmatched edges variable→value turns the cycle case into x and v sharing a strongly connected component, and the path case into v reaching a free value. Régin's theorem states that these are precisely the supported edges, so removing the rest leaves generalized arc consistency and never removes a value used by a solution.",
        complexityRationale:
            "Kuhn's matching is O(V·E) for V variables and E allowed pairs. The reachability closure over V+D nodes is O((V+D)³), which is fine for the small visualized instances, and the support test scans every edge. The adjacency and reachability tables use O(V·D) space.",
        uses: [
            "Propagating all-different in constraint solvers",
            "Sudoku, scheduling, and assignment models",
            "The matching-based core of many global constraints",
        ],
        references: [
            "Régin, A Filtering Algorithm for Constraints of Difference in CSPs, AAAI 1994",
            "Rossi, van Beek, and Walsh, Handbook of Constraint Programming, Chapter 3",
        ],
        workedExample:
            "With X={1,2}, Y={1,2}, Z={1,2,3}, a maximum matching is X-2, Y-1, Z-3. Orienting edges creates the cycle X→1→Y→2→X. Z can reach that cycle but nothing reaches Z, and no value is free, so the edges Z-1 and Z-2 are unsupported. Z is reduced to {3}, which is exactly the only value left for it in any solution.",
    },
    id: "regin-all-different",
    name: "Régin's All-Different Filtering",
    category: "searching",
    complexity: { time: "O(V·E + (V+D)³)", space: "O(V·D)" },
    defaultInput: { domains: { X: [1, 2], Y: [1, 2], Z: [1, 2, 3] } },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the variable domains of one all-different constraint",
        "build a maximum matching between variables and values with augmenting paths",
        "if a variable stays unmatched: fail, since no solution exists",
        "orient matched edges value → variable and unmatched edges variable → value",
        "compute SCCs and mark values that can reach an unmatched value",
        "keep (x,v) if it is matched, x and v share an SCC, or v reaches a free value",
        "remove every unsupported value from its variable's domain",
        "done: the domains are generalized arc consistent",
    ],
};

export default module;
