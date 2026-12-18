/**
 * yannakakis-join.ts - Yannakakis Acyclic Join Evaluation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Yannakakis evaluates a conjunctive query whose relations form an acyclic
 * hypergraph in time polynomial in the input and output size. It works on a
 * join tree: relations are nodes and shared variables label the edges. First a
 * full reducer runs semijoins from the leaves toward the root and then from
 * the root toward the leaves, deleting every tuple that cannot appear in any
 * answer. After that the reduced relations are joined in tree order with no
 * backtracking, because every surviving tuple is guaranteed to extend to a
 * full answer. This module evaluates a chain of relations, the simplest
 * acyclic query, and shows each deletion.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(input size + output size) for a fixed query
 *   Space: O(input size + output size)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per relation; each cell is one tuple shown as comma values.
 *   - The relation being reduced is yellow; deleted tuples turn red; tuples
 *     that survive the reducer turn green.
 *   - Metadata tracks kept counts and the partial join result.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Relation {
    vars: string[];
    rows: number[][];
}

interface YannakakisInput {
    relations?: Array<{ vars?: string[]; rows?: number[][] }>;
}

const DEFAULT_RELATIONS: Relation[] = [
    {
        vars: ["A", "B"],
        rows: [
            [1, 10],
            [2, 20],
            [3, 30],
            [9, 90],
        ],
    },
    {
        vars: ["B", "C"],
        rows: [
            [10, 100],
            [20, 200],
            [30, 300],
        ],
    },
    {
        vars: ["C", "D"],
        rows: [
            [100, 7],
            [200, 8],
            [300, 9],
            [900, 0],
        ],
    },
];

function normalize(task: YannakakisInput): Relation[] {
    if (!Array.isArray(task.relations) || task.relations.length < 2) return DEFAULT_RELATIONS;
    return task.relations.map((relation, index) => {
        const vars =
            Array.isArray(relation.vars) && relation.vars.length > 0
                ? relation.vars.map(String)
                : [`r${index}a`, `r${index}b`];
        const rows = Array.isArray(relation.rows)
            ? relation.rows
                  .filter((row) => Array.isArray(row) && row.length === vars.length)
                  .map((row) => row.map((value) => Number(value) || 0))
            : [];
        return { vars, rows };
    });
}

function sharedVars(a: Relation, b: Relation): string[] {
    return a.vars.filter((name) => b.vars.includes(name));
}

function keyOf(vars: string[], row: number[], shared: string[]): string {
    return shared.map((name) => row[vars.indexOf(name)] ?? 0).join("|");
}

function makeCells(
    relations: Relation[],
    removed: boolean[][],
    active: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    relations.forEach((relation, r) => {
        relation.rows.forEach((row, t) => {
            const isRemoved = removed[r]?.[t] ?? false;
            let state: EntityState = "idle";
            if (isRemoved) state = "error";
            else if (done) state = "sorted";
            else if (r === active) state = "comparing";
            else state = "visited";
            entities.push({
                id: `cell-${r}-${t}`,
                type: "cell",
                label: row.join(","),
                value: row[0] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    relation: r,
                    tuple: t,
                    removed: isRemoved,
                    vars: relation.vars.join(","),
                },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const relations = normalize((input as YannakakisInput | null) ?? {});
    const removed = relations.map((relation) => relation.rows.map(() => false));

    const kept = (index: number): number[][] =>
        (relations[index]?.rows ?? []).filter((_, t) => !(removed[index]?.[t] ?? false));
    const keptCounts = () => relations.map((_, index) => kept(index).length);

    let resultVars = [...(relations[0]?.vars ?? [])];
    let result: number[][] = kept(0).map((row) => [...row]);

    const meta = (phase: string) => ({
        phase,
        relations: relations.map((relation) => relation.vars.join(",")),
        kept: keptCounts(),
        result: result.map((row) => [...row]),
    });

    yield {
        stepNumber: 0,
        entities: makeCells(relations, removed, -1, false),
        edges: [],
        description: `Join tree over ${relations.length} relations: ${relations.map((r) => `(${r.vars.join(",")})`).join(" - ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("build"),
    };

    let step = 1;

    const semijoin = (childIndex: number, parentIndex: number, line: number, direction: string) => {
        const child = relations[childIndex];
        const parent = relations[parentIndex];
        if (!child || !parent) return;
        const shared = sharedVars(child, parent);
        const parentKeys = new Set(kept(parentIndex).map((row) => keyOf(parent.vars, row, shared)));
        let deleted = 0;
        child.rows.forEach((row, t) => {
            if (removed[childIndex]?.[t]) return;
            if (!parentKeys.has(keyOf(child.vars, row, shared))) {
                removed[childIndex]![t] = true;
                deleted += 1;
            }
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(relations, removed, childIndex, false),
            edges: [],
            description: `${direction} semijoin on (${shared.join(",") || "no shared variable"}): deleted ${deleted} tuple(s) from relation ${childIndex}.`,
            codeLineNumber: line,
            layout: "grid",
            meta: meta(direction),
        };
        step += 1;
        return frame;
    };

    for (let index = relations.length - 1; index >= 1; index -= 1) {
        yield {
            stepNumber: step,
            entities: makeCells(relations, removed, index, false),
            edges: [],
            description: `Bottom-up: reducing relation ${index} against its parent ${index - 1}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta("bottom-up"),
        };
        step += 1;
        const frame = semijoin(index, index - 1, 2, "bottom-up");
        if (frame) {
            yield frame;
        }
    }

    for (let index = 1; index < relations.length; index += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(relations, removed, index - 1, false),
            edges: [],
            description: `Top-down: reducing relation ${index - 1} against its child ${index}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta("top-down"),
        };
        step += 1;
        const frame = semijoin(index - 1, index, 4, "top-down");
        if (frame) {
            yield frame;
        }
    }

    // The reducer may have deleted tuples from relation 0, so restart the
    // partial result from the surviving tuples before the tree-order join.
    resultVars = [...(relations[0]?.vars ?? [])];
    result = kept(0).map((row) => [...row]);

    yield {
        stepNumber: step,
        entities: makeCells(relations, removed, -1, false),
        edges: [],
        description: "Reducer finished; every surviving tuple extends to a full answer.",
        codeLineNumber: 5,
        layout: "grid",
        meta: meta("evaluate"),
    };
    step += 1;

    for (let index = 1; index < relations.length; index += 1) {
        const relation = relations[index];
        if (!relation) continue;
        const shared = resultVars.filter((name) => relation.vars.includes(name));
        const resultIndex = shared.map((name) => resultVars.indexOf(name));
        const relationIndex = shared.map((name) => relation.vars.indexOf(name));
        const newVars = [
            ...resultVars,
            ...relation.vars.filter((name) => !resultVars.includes(name)),
        ];
        const joined: number[][] = [];
        for (const partial of result) {
            for (const row of kept(index)) {
                const compatible = shared.every(
                    (_, k) => partial[resultIndex[k] ?? 0] === row[relationIndex[k] ?? 0],
                );
                if (!compatible) continue;
                joined.push(
                    newVars.map((name) => {
                        const left = resultVars.indexOf(name);
                        if (left >= 0) return partial[left] ?? 0;
                        return row[relation.vars.indexOf(name)] ?? 0;
                    }),
                );
            }
        }
        result = joined;
        resultVars = newVars;
        yield {
            stepNumber: step,
            entities: makeCells(relations, removed, index, false),
            edges: [],
            description: `Joined relation ${index} on (${shared.join(",")}): partial result now has ${result.length} tuple(s).`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta("evaluate"),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(relations, removed, -1, true),
        edges: [],
        description: `Full join complete with ${result.length} answer tuple(s).`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...meta("done"), answer: result.map((row) => [...row]) },
    };
}

/** The Yannakakis join module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Some tuples can never appear in an answer because a value they need is missing from a neighboring relation. If those dead tuples are removed first, working outward from the leaves and then back inward, nothing is left that cannot be completed. The final join then proceeds without ever backtracking, because every path through the tree is guaranteed to succeed.",
        invariants: [
            "A deleted tuple is never restored; it had no match in a neighbor.",
            "After the reducer, every kept tuple matches some kept tuple across each tree edge.",
            "The partial result always holds exactly the join of the processed relations.",
        ],
        correctness:
            "The full reducer removes a tuple only when it cannot join with a neighbor, so it can never remove a tuple that participates in an answer. Conversely, every tuple that survives can be extended greedily along the tree: at each edge the neighbor holds a matching tuple, and those neighbors survive too. Hence the final nested join finds exactly the tuples of the original join, with no false negatives from the reduction and no false positives from the join.",
        complexityRationale:
            "Each semijoin builds one hash set from a relation and scans another, costing linear time in their sizes. There are two passes over the tree edges, so the reducer is linear in the input. The final join is output-sensitive because each combination produced is part of the answer, so the total is O(input plus output) for a fixed query.",
        uses: [
            "Query planners that exploit acyclicity to avoid exponential joins",
            "Constraint satisfaction with acyclic constraint graphs",
            "Probabilistic inference on tree-structured graphical models",
        ],
        references: [
            "Yannakakis, Algorithms for Acyclic Database Schemes, VLDB 1981",
            "Abiteboul, Hull, and Vianu, Foundations of Databases, Chapter 6",
        ],
        workedExample:
            "With A-B, B-C, and C-D relations, the bottom-up pass deletes an A-B tuple whose B is absent from the B-C relation. The top-down pass then deletes a B-C tuple whose B or C has no partner. The surviving tuples join to one row per consistent path, and every such row is a real answer.",
    },
    id: "yannakakis-join",
    name: "Yannakakis Acyclic Join",
    category: "production-systems",
    complexity: { time: "O(input + output)", space: "O(input + output)" },
    defaultInput: { relations: DEFAULT_RELATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "read the relations and build the join tree over shared variables",
        "for each relation from the leaves toward the root",
        "delete tuples whose join key has no matching tuple in the parent",
        "for each relation from the root toward the leaves",
        "delete tuples whose join key has no matching tuple in the child",
        "for each relation in tree order",
        "join its surviving tuples with the partial result on shared variables",
        "done: report the full join result",
    ],
};

export default module;
