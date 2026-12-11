/**
 * scope-graph.ts – Scope Graph
 *
 * A scope graph is a name-resolution data structure: each scope owns local
 * declarations and points at its lexical parent. Resolving a name inspects the
 * starting scope and then walks parent edges outward, stopping at the first
 * declaration. That first hit shadows every outer declaration of the same name.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Resolve:  O(d) for d scope depth
 *   Space:    O(scopes + declarations)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Scopes are nodes, parent links are edges.
 *   - The scope under inspection is COMPARING.
 *   - The scope that answers a query is SORTED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Resolution follows lexical edges only.
 *   - An inner declaration always shadows an outer one.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ScopeSpec {
    id: number;
    parent: number | null;
    decls: Record<string, string>;
}

interface QuerySpec {
    from: number;
    name: string;
}

/** The Scope Graph generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { scopes?: ScopeSpec[]; queries?: QuerySpec[] } | null) ?? {};
    const scopes: ScopeSpec[] = Array.isArray(task.scopes)
        ? task.scopes
        : [
              { id: 0, parent: null, decls: { x: "global x" } },
              { id: 1, parent: 0, decls: { y: "function y" } },
              { id: 2, parent: 1, decls: { x: "inner x" } },
              { id: 3, parent: 1, decls: {} },
          ];
    const queries: QuerySpec[] = Array.isArray(task.queries)
        ? task.queries
        : [
              { from: 2, name: "x" },
              { from: 3, name: "y" },
              { from: 3, name: "x" },
          ];

    const byId = new Map<number, ScopeSpec>(scopes.map((scope) => [scope.id, scope]));
    const shownScopes = new Set<number>();
    const shownEdges: Array<[number, number]> = [];
    let step = 0;

    const build = (
        message: string,
        line: number,
        hot: Set<number>,
        resolved: number | null,
        query: QuerySpec | null,
    ): VisualFrame => {
        const entities: VisualEntity[] = scopes
            .filter((scope) => shownScopes.has(scope.id))
            .map((scope) => {
                const names = Object.keys(scope.decls);
                return {
                    id: `s-${scope.id}`,
                    type: "node" as const,
                    label: names.length > 0 ? `S${scope.id} {${names.join(",")}}` : `S${scope.id}`,
                    value: scope.id,
                    state:
                        resolved === scope.id
                            ? ("sorted" as const)
                            : hot.has(scope.id)
                              ? ("comparing" as const)
                              : ("idle" as const),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { scope: scope.id, declarations: names.join(",") },
                };
            });
        const edges: VisualEdge[] = shownEdges.map(([parent, child]) => ({
            id: `p-${parent}-${child}`,
            sourceId: `s-${parent}`,
            targetId: `s-${child}`,
            label: "lexical",
            state: hot.has(child) ? ("active" as const) : ("idle" as const),
            directed: true,
        }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: { scopes: shownScopes.size },
        };
        if (query !== null) {
            frame.meta.from = query.from;
            frame.meta.name = query.name;
        }
        return frame;
    };

    yield build("Empty scope graph with no scopes or declarations.", 0, new Set(), null, null);
    step += 1;

    const resolveFrame = (
        message: string,
        hot: Set<number>,
        scope: number | null,
        label: string | null,
        query: QuerySpec,
    ): VisualFrame => {
        const frame = build(message, 5, hot, scope, query);
        frame.meta.resolved = label;
        return frame;
    };

    for (const scope of scopes) {
        shownScopes.add(scope.id);
        const names = Object.keys(scope.decls);
        yield build(
            names.length > 0
                ? `Add scope ${scope.id} declaring ${names.join(", ")}.`
                : `Add scope ${scope.id} with no declarations.`,
            1,
            new Set([scope.id]),
            null,
            null,
        );
        step += 1;
    }

    for (const scope of scopes) {
        if (scope.parent === null) {
            continue;
        }
        shownEdges.push([scope.parent, scope.id]);
        yield build(`Link scope ${scope.id} to its lexical parent ${scope.parent}.`, 2, new Set([scope.id]), null, null);
        step += 1;
    }

    for (const query of queries) {
        let current: number | null = query.from;
        yield build(
            `Resolve ${query.name} starting in scope ${query.from}: inspect local declarations.`,
            3,
            new Set([query.from]),
            null,
            query,
        );
        step += 1;
        for (;;) {
            if (current === null) {
                yield resolveFrame(`${query.name} is unresolved: no scope declares it.`, new Set(), null, null, query);
                step += 1;
                break;
            }
            const scope = byId.get(current);
            const hit = scope?.decls[query.name];
            if (hit !== undefined) {
                yield resolveFrame(
                    `${query.name} resolves to "${hit}" in scope ${current}; outer declarations are shadowed.`,
                    new Set([current]),
                    current,
                    hit,
                    query,
                );
                step += 1;
                break;
            }
            const parent = scope?.parent ?? null;
            if (parent === null) {
                yield resolveFrame(
                    `Scope ${current} has no declaration of ${query.name} and no parent; it is unresolved.`,
                    new Set([current]),
                    null,
                    null,
                    query,
                );
                step += 1;
                break;
            }
            yield build(
                `No ${query.name} in scope ${current}: follow the parent edge to scope ${parent}.`,
                4,
                new Set([parent]),
                null,
                query,
            );
            step += 1;
            current = parent;
        }
    }

    yield build("Done: every query is resolved or reported unresolved.", 6, new Set(), null, null);
}

/** The Scope Graph module, registered with the engine. */
const module: AlgorithmModule = {
    id: "scope-graph",
    name: "Scope Graph",
    category: "production-systems",
    complexity: { time: "O(depth) resolve", space: "O(n)" },
    defaultInput: {
        scopes: [
            { id: 0, parent: null, decls: { x: "global x" } },
            { id: 1, parent: 0, decls: { y: "function y" } },
            { id: 2, parent: 1, decls: { x: "inner x" } },
            { id: 3, parent: 1, decls: {} },
        ],
        queries: [
            { from: 2, name: "x" },
            { from: 3, name: "y" },
            { from: 3, name: "x" },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize an empty scope graph with root scope",
        "add each scope with its local declarations",
        "link each child scope to its lexical parent",
        "resolve name: inspect declarations in the starting scope",
        "if absent, move to the parent scope and repeat",
        "stop at the first declaration found, which shadows outer ones",
        "done: every query has a resolved declaration or is unresolved",
    ],
    education: {
        intuition:
            "Lexical scoping is a walk outward: a name is looked up where it is used, then in the enclosing scope, and so on. Modeling scopes as nodes and parent links as edges turns that walk into graph reachability. The first declaration encountered wins, which is exactly shadowing.",
        invariants: [
            "Every scope has at most one lexical parent.",
            "A resolution path is a chain of parent edges from the query scope.",
            "The first declaration on that chain is the only one that can be visible.",
        ],
        correctness:
            "The walk starts at the query scope and visits exactly the scopes on its parent chain, in order of increasing lexical distance. Every visible declaration must lie on that chain, and the first one encountered is the innermost, so returning it matches lexical scoping. Reaching a scope with no parent without a hit proves the name is unbound.",
        complexityRationale:
            "Each step moves one parent edge, so a query costs O(d) for depth d. The graph stores one node per scope and one edge per parent, O(n) space.",
        uses: [
            "Name resolution in compilers and interpreters",
            "Editor go-to-definition and rename",
            "Configuration lookup with layered overrides",
        ],
        references: [
            "P. Neron et al., \"A Theory of Name Resolution\", ESOP 2015",
            "T. Reps and T. Turnidge, \"Program Analysis via Graph Reachability\", 1996",
        ],
        workedExample:
            "With S2 inside S1 inside S0, resolving x from S2 finds \"inner x\" locally and never sees S0. Resolving x from S3 skips S3 and S1 and reaches \"global x\" in S0. Resolving y from S3 stops at S1.",
    },
};

export default module;
