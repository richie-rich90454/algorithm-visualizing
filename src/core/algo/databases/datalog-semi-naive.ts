/**
 * datalog-semi-naive.ts - Semi-naive Datalog fixpoint evaluation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Datalog program derives the least fixpoint of a set of rules. Evaluating
 * every rule against the whole relation on every round re-derives tuples that
 * are already known. Semi-naive evaluation keeps only the tuples discovered in
 * the previous round (the delta) and joins the delta with the extensional
 * relation, so each round derives only tuples that could not have been found
 * earlier.
 *
 * The demo program is transitive reachability over a directed edge relation:
 *   reach(X, Z) :- edge(X, Z).
 *   reach(X, Z) :- reach(X, Y), edge(Y, Z).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * |delta| * |edge|) worst case
 *   Space: O(|reach| + |delta|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell is one reach tuple, sorted for stable output.
 *   - Tuples in the current delta are highlighted; older tuples are settled.
 *   - The final frame holds the complete least fixpoint.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Edge = [number, number];

function parseEdges(value: unknown): Edge[] {
    if (!Array.isArray(value)) return [];
    const edges: Edge[] = [];
    for (const row of value) {
        if (!Array.isArray(row) || row.length < 2) continue;
        const from = Math.floor(Number(row[0]));
        const to = Math.floor(Number(row[1]));
        if (Number.isFinite(from) && Number.isFinite(to)) edges.push([from, to]);
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { edges?: unknown } | null) ?? {};
    const parsed = parseEdges(task.edges);
    const edges: Edge[] =
        parsed.length > 0
            ? parsed
            : [
                  [1, 2],
                  [2, 3],
                  [3, 1],
                  [2, 4],
              ];

    const reach = new Set<string>();
    let delta = new Set<string>();
    let iteration = 0;
    let step = 0;

    const tupleKey = (from: number, to: number): string => `${from}->${to}`;

    const snap = (description: string, line: number): VisualFrame => {
        const ordered = [...reach].sort();
        const entities: VisualEntity[] = ordered.map((tuple, index) => ({
            id: `tuple-${tuple}`,
            type: "cell" as const,
            label: tuple,
            value: tuple,
            state: (delta.has(tuple) ? "comparing" : "sorted") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, iteration },
        }));
        return {
            stepNumber: step,
            entities:
                ordered.length > 0
                    ? entities
                    : [
                          {
                              id: "empty",
                              type: "cell" as const,
                              label: "(empty)",
                              value: 0,
                              state: "idle" as EntityState,
                              x: 0,
                              y: 0,
                              width: 0,
                              height: 0,
                              metadata: { row: 0, col: 0, iteration },
                          },
                      ],
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { reach: ordered, delta: [...delta].sort(), iteration },
        };
    };

    yield snap("Start with an empty reach relation and no delta tuples.", 0);
    step += 1;

    for (const [from, to] of edges) {
        reach.add(tupleKey(from, to));
        delta.add(tupleKey(from, to));
    }
    yield snap(`Seed the base rule reach(X,Z) :- edge(X,Z) with ${delta.size} tuple(s).`, 1);
    step += 1;

    while (delta.size > 0) {
        iteration += 1;
        yield snap(`Iteration ${iteration}: delta holds ${delta.size} tuple(s) to extend.`, 2);
        step += 1;

        const candidates = new Set<string>();
        for (const tuple of [...delta].sort()) {
            const [fromText, middleText] = tuple.split("->");
            const from = Number(fromText);
            const middle = Number(middleText);
            for (const [edgeFrom, edgeTo] of edges) {
                if (edgeFrom === middle) candidates.add(tupleKey(from, edgeTo));
            }
        }
        yield snap(`Join delta with edge: ${candidates.size} candidate tuple(s) derived.`, 3);
        step += 1;

        const fresh = [...candidates].filter((tuple) => !reach.has(tuple)).sort();
        yield snap(`Discard tuples already in reach: ${fresh.length} new tuple(s) remain.`, 4);
        step += 1;

        for (const tuple of fresh) reach.add(tuple);
        yield snap(`Union the new tuples into reach, now ${reach.size} tuple(s).`, 5);
        step += 1;

        delta = new Set(fresh);
        yield snap(
            `Set delta to the new tuples; ${delta.size} tuple(s) carry to the next iteration.`,
            6,
        );
        step += 1;
    }

    yield snap(`Fixpoint reached: reach holds ${reach.size} tuple(s) and no new tuples remain.`, 7);
}

const module: AlgorithmModule = {
    id: "datalog-semi-naive",
    name: "Semi-Naive Datalog",
    category: "databases",
    complexity: { time: "O(rounds * |delta| * |edge|)", space: "O(|reach|)" },
    defaultInput: {
        edges: [
            [1, 2],
            [2, 3],
            [3, 1],
            [2, 4],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize reach as empty and delta as empty",
        "seed delta with reach(X,Z) :- edge(X,Z)",
        "repeat while delta is not empty",
        "join delta with edge to derive reach(X,Z) :- reach(X,Y), edge(Y,Z)",
        "discard tuples already in reach to get the new tuples",
        "reach = reach union new",
        "delta = new",
        "done: reach is the least fixpoint",
    ],
    education: {
        intuition:
            "Instead of re-deriving everything on each round, semi-naive evaluation only extends the tuples discovered last round. Joining that delta with the base relation finds everything that is one step further out, and repeating until the delta is empty reaches the least fixpoint.",
        invariants: [
            "Every tuple in reach is derivable from the edge facts by the two rules.",
            "The delta holds exactly the tuples added in the previous round.",
            "A tuple is never added to reach twice.",
            "When the loop ends no rule can derive a tuple outside reach.",
        ],
        correctness:
            "The base rule seeds all one-edge paths. The recursive rule extends a path of length k by one edge, so after round k every tuple in reach is a path of length at most k and every path of length k has been considered. Because reach only grows and is bounded by the finite set of node pairs, the loop terminates, and at termination the delta is empty, so reach is closed under both rules: it is the least fixpoint.",
        complexityRationale:
            "Each round scans the current delta and, for each tuple, matches outgoing edges, costing O(|delta| * |edge|) in the worst case. The number of rounds is bounded by the longest simple path, so total time is O(rounds * |delta| * |edge|). The relations store each derived tuple once, giving O(|reach|) space.",
        uses: [
            "Declarative query languages and rule engines",
            "Program analysis such as points-to and dataflow facts",
            "Network reachability and access-control policy checking",
            "Knowledge-graph inference",
        ],
        references: [
            "Bancilhon, Maier, Sagiv, and Ullman, Magic Sets and Other Strange Ways to Implement Logic Programs, 1986",
            "Abiteboul, Hull, and Vianu, Foundations of Databases, Addison-Wesley, 1995",
            "Ullman, Principles of Database and Knowledge-Base Systems, Volume I, 1988",
        ],
        workedExample:
            "With edges 1->2, 2->3, 3->1, 2->4 the seed delta is all four edges. The first round joins 1->2 with 2->3 and 2->4 to add 1->3 and 1->4, joins 2->3 with 3->1 to add 2->1, and so on. Later rounds close the cycle until reach contains every pair of nodes on a path, and the next delta is empty.",
    },
};

export default module;
