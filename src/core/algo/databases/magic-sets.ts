/**
 * magic-sets.ts - Magic Sets query rewriting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Evaluating a Datalog query such as reach(1, Z) bottom-up computes every
 * source, most of which can never contribute to the answer. Magic sets rewrite
 * the program so the bound argument of the query seeds a magic predicate. The
 * magic facts propagate along the rules, and only derivations whose bound
 * argument is magic are evaluated. The answer is unchanged, but the work is
 * restricted to the part of the relation the query can actually reach.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|magic| * |edge| + |answer|)
 *   Space: O(|magic| + |answer|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the magic nodes discovered so far.
 *   - Row 1 shows the answer tuples reach(1, Z).
 *   - The final frame holds the complete answer for the query constant.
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
    const task = (input as { edges?: unknown; start?: unknown } | null) ?? {};
    const parsed = parseEdges(task.edges);
    const edges: Edge[] =
        parsed.length > 0
            ? parsed
            : [
                  [1, 2],
                  [2, 3],
                  [3, 4],
                  [2, 5],
                  [5, 1],
              ];
    const start = Number.isFinite(Number(task.start)) ? Math.floor(Number(task.start)) : 1;

    const magic: number[] = [start];
    const magicSet = new Set<number>(magic);
    const answer = new Set<string>();
    let step = 0;

    const snap = (description: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        magic.forEach((node, index) => {
            entities.push({
                id: `magic-${node}`,
                type: "cell" as const,
                label: `magic(${node})`,
                value: node,
                state: "pivot" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            });
        });
        [...answer].sort().forEach((tuple, index) => {
            entities.push({
                id: `answer-${tuple}`,
                type: "cell" as const,
                label: tuple,
                value: tuple,
                state: "sorted" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index },
            });
        });
        return {
            stepNumber: step,
            entities:
                entities.length > 0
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
                              metadata: { row: 0, col: 0 },
                          },
                      ],
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { magic: [...magic].sort((a, b) => a - b), answer: [...answer].sort(), start },
        };
    };

    yield snap(
        `Adorn the query reach(${start}, Z): the first argument is bound and the second is free.`,
        0,
    );
    step += 1;

    yield snap(`Seed the magic predicate with the query constant: magic(${start}).`, 1);
    step += 1;

    let frontier = [start];
    while (frontier.length > 0) {
        yield snap(`Magic set has ${magicSet.size} node(s); propagate the frontier.`, 2);
        step += 1;

        const next: number[] = [];
        for (const node of frontier) {
            for (const [from, to] of edges) {
                if (from !== node || magicSet.has(to)) continue;
                magicSet.add(to);
                magic.push(to);
                next.push(to);
                yield snap(`Edge ${from}->${to} with magic(${from}) adds magic(${to}).`, 3);
                step += 1;
            }
        }
        frontier = next;
    }

    yield snap(
        "Magic set is complete; rewrite each rule to require magic on its bound argument.",
        4,
    );
    step += 1;

    const queue = [start];
    const seen = new Set<number>([start]);
    while (queue.length > 0) {
        const node = queue.shift() as number;
        for (const [from, to] of edges) {
            if (from !== node) continue;
            answer.add(`${start}->${to}`);
            if (!seen.has(to)) {
                seen.add(to);
                queue.push(to);
            }
        }
        yield snap(
            `Evaluate only magic-bound sources: reach(${start}, Z) now has ${answer.size} tuple(s).`,
            5,
        );
        step += 1;
    }

    yield snap(`Done: reach(${start}, Z) holds ${answer.size} answer tuple(s).`, 6);
}

const module: AlgorithmModule = {
    id: "magic-sets",
    name: "Magic Sets",
    category: "databases",
    complexity: { time: "O(|magic| * |edge| + |answer|)", space: "O(|magic| + |answer|)" },
    defaultInput: {
        edges: [
            [1, 2],
            [2, 3],
            [3, 4],
            [2, 5],
            [5, 1],
        ],
        start: 1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "adorn the query reach(1, Z), marking the first argument bound",
        "seed the magic predicate with the query constant: magic(1)",
        "while the magic set still grows",
        "for magic(X) and edge(X, Y), add magic(Y)",
        "rewrite rules to require magic on the bound argument",
        "evaluate reach only from magic-bound sources",
        "done: return the answer reach(1, Z)",
    ],
    education: {
        intuition:
            "A query with a constant tells us where evaluation should start. Magic sets turn that constant into an extra predicate that flows through the same rules as the data, so the engine derives only facts that lie on a path from the query constant.",
        invariants: [
            "The magic predicate contains exactly the nodes reachable from the query constant.",
            "Every answer tuple is a path from the query constant.",
            "Rewriting never removes an answer that bottom-up evaluation would find.",
            "The final answer equals the unrestricted closure restricted to the query constant.",
        ],
        correctness:
            "Magic facts are seeded with the query constant and propagate along exactly the edges the recursive rule follows, so magic(X) holds iff X is reachable from the constant. The rewritten rules only derive reach tuples whose source is magic, and every such source is reachable, so no answer is lost. Conversely every derived answer is a genuine path from the constant, so the rewritten program returns exactly the query answer.",
        complexityRationale:
            "Propagating magic visits each node once and scans the edges of visited nodes, costing O(|magic| * |edge|) in the worst case. Evaluating the restricted reach relation derives at most one tuple per reachable target, adding O(|answer|). Storing the magic nodes and answer tuples takes O(|magic| + |answer|) space.",
        uses: [
            "Bottom-up evaluation of recursive Datalog queries",
            "Logic-programming engines and deductive databases",
            "Optimizing recursive SQL and graph queries",
            "Static analysis with demand-driven rules",
        ],
        references: [
            "Bancilhon, Maier, Sagiv, and Ullman, Magic Sets and Other Strange Ways to Implement Logic Programs, 1986",
            "Beeri and Ramakrishnan, On the Power of Magic, 1987",
            "Abiteboul, Hull, and Vianu, Foundations of Databases, Addison-Wesley, 1995",
        ],
        workedExample:
            "For the query reach(1, Z) and edges 1->2, 2->3, 3->4, 2->5, 5->1, magic starts as {1}. Propagation adds 2, then 3, 5, 4, and returns to 1. Evaluating only magic sources yields 1->2, 1->3, 1->4, 1->5 and then 1->1, exactly the nodes reachable from 1.",
    },
};

export default module;
