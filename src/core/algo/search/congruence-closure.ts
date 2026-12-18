/**
 * congruence-closure.ts – Congruence Closure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Congruence closure decides equality in the theory of uninterpreted functions.
 * It starts with every ground subterm in its own equivalence class, merges the
 * two sides of each asserted equality, and then closes the relation under the
 * congruence rule: if two terms have the same function symbol and their
 * arguments are pairwise equal, the terms themselves are equal. Merges repeat
 * until nothing changes. A query is answered by checking whether its two sides
 * landed in the same class; a disequality whose sides merged proves the
 * assertions unsatisfiable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t² · log t) for t ground terms in the simple fixed-point version
 *   Space: O(t) for the union-find classes and the term table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each ground term is a node; function terms point at their arguments.
 *   - The pair being merged is YELLOW (comparing) and the merge target PINK.
 *   - Congruent pairs are compared before they are merged.
 *   - The query terms turn GREEN (sorted) when they are proved equal.
 *   - A violated disequality flashes RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Congruence is the least equivalence relation containing the equalities.
 *   - Immutable function symbols are respected: equal arguments force equal
 *     results, but different symbols are never merged by congruence alone.
 *   - The procedure is a decision procedure: satisfiable iff no disequality is
 *     forced equal.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

export interface Term {
    op: string;
    args: Term[];
}

export interface CongruenceProblem {
    equalities: Array<[Term, Term]>;
    disequalities: Array<[Term, Term]>;
    query: [Term, Term];
}

type CongruenceEvent =
    | { kind: "start"; classes: string[][] }
    | { kind: "merge-equality"; left: string; right: string; classes: string[][] }
    | { kind: "compare"; left: string; right: string; congruent: boolean; classes: string[][] }
    | { kind: "merge-congruence"; left: string; right: string; classes: string[][] }
    | { kind: "fixpoint"; classes: string[][] }
    | { kind: "violated"; left: string; right: string; classes: string[][] }
    | { kind: "query"; left: string; right: string; equal: boolean; classes: string[][] }
    | { kind: "done"; equal: boolean; satisfiable: boolean; classes: string[][] };

export interface CongruenceSolution {
    satisfiable: boolean;
    queryEqual: boolean;
    classes: string[][];
    events: CongruenceEvent[];
}

const leaf = (name: string): Term => ({ op: name, args: [] });
const apply = (op: string, ...args: Term[]): Term => ({ op, args });

const defaultProblem: CongruenceProblem = {
    equalities: [
        [leaf("a"), leaf("b")],
        [apply("f", leaf("a")), leaf("c")],
        [apply("f", leaf("b")), leaf("d")],
    ],
    disequalities: [],
    query: [leaf("c"), leaf("d")],
};

const termKey = (term: Term): string =>
    term.args.length === 0 ? term.op : `${term.op}(${term.args.map(termKey).join(",")})`;

function collectTerms(term: Term, into: Map<string, Term>): void {
    into.set(termKey(term), term);
    for (const argument of term.args) collectTerms(argument, into);
}

class UnionFind {
    private readonly parent: number[];
    private readonly size: number[];

    constructor(count: number) {
        this.parent = Array.from({ length: count }, (_, index) => index);
        this.size = new Array(count).fill(1);
    }

    find(id: number): number {
        let root = id;
        while (this.parent[root] !== root) root = this.parent[root] as number;
        let cursor = id;
        while (this.parent[cursor] !== root) {
            const next = this.parent[cursor] as number;
            this.parent[cursor] = root;
            cursor = next;
        }
        return root;
    }

    union(a: number, b: number): boolean {
        const rootA = this.find(a);
        const rootB = this.find(b);
        if (rootA === rootB) return false;
        const [big, small] =
            (this.size[rootA] as number) >= (this.size[rootB] as number)
                ? [rootA, rootB]
                : [rootB, rootA];
        this.parent[small] = big;
        this.size[big] = (this.size[big] as number) + (this.size[small] as number);
        return true;
    }
}

/**
 * Compute the congruence closure of a set of ground equalities.
 *
 * @param problem Equalities, optional disequalities, and one query.
 * @returns Satisfiability, the query decision, the final classes, and the trace.
 */
export function solveCongruence(problem: CongruenceProblem): CongruenceSolution {
    const table = new Map<string, Term>();
    for (const [left, right] of [...problem.equalities, ...problem.disequalities, problem.query]) {
        collectTerms(left, table);
        collectTerms(right, table);
    }
    const keys = [...table.keys()].sort();
    const indexOf = new Map<string, number>(keys.map((key, index) => [key, index]));
    const uf = new UnionFind(keys.length);

    const classesNow = (): string[][] => {
        const groups = new Map<number, string[]>();
        keys.forEach((key, index) => {
            const root = uf.find(index);
            const group = groups.get(root) ?? [];
            group.push(key);
            groups.set(root, group);
        });
        return [...groups.values()]
            .map((group) => group.sort())
            .sort((left, right) => (left[0] as string).localeCompare(right[0] as string));
    };

    const events: CongruenceEvent[] = [{ kind: "start", classes: classesNow() }];

    for (const [left, right] of problem.equalities) {
        const leftKey = termKey(left);
        const rightKey = termKey(right);
        uf.union(indexOf.get(leftKey) as number, indexOf.get(rightKey) as number);
        events.push({
            kind: "merge-equality",
            left: leftKey,
            right: rightKey,
            classes: classesNow(),
        });
    }

    let changed = true;
    while (changed) {
        changed = false;
        const groups = new Map<string, string[]>();
        for (const key of keys) {
            const term = table.get(key) as Term;
            const signature = `${term.op}/${term.args.length}`;
            const group = groups.get(signature) ?? [];
            group.push(key);
            groups.set(signature, group);
        }
        for (const group of groups.values()) {
            for (let i = 0; i < group.length; i += 1) {
                for (let j = i + 1; j < group.length; j += 1) {
                    const leftKey = group[i] as string;
                    const rightKey = group[j] as string;
                    const leftTerm = table.get(leftKey) as Term;
                    const rightTerm = table.get(rightKey) as Term;
                    const congruent = leftTerm.args.every(
                        (argument, position) =>
                            uf.find(indexOf.get(termKey(argument)) as number) ===
                            uf.find(
                                indexOf.get(termKey(rightTerm.args[position] as Term)) as number,
                            ),
                    );
                    events.push({
                        kind: "compare",
                        left: leftKey,
                        right: rightKey,
                        congruent,
                        classes: classesNow(),
                    });
                    if (
                        congruent &&
                        uf.union(indexOf.get(leftKey) as number, indexOf.get(rightKey) as number)
                    ) {
                        changed = true;
                        events.push({
                            kind: "merge-congruence",
                            left: leftKey,
                            right: rightKey,
                            classes: classesNow(),
                        });
                    }
                }
            }
        }
    }
    events.push({ kind: "fixpoint", classes: classesNow() });

    let satisfiable = true;
    for (const [left, right] of problem.disequalities) {
        const leftKey = termKey(left);
        const rightKey = termKey(right);
        if (uf.find(indexOf.get(leftKey) as number) === uf.find(indexOf.get(rightKey) as number)) {
            satisfiable = false;
            events.push({
                kind: "violated",
                left: leftKey,
                right: rightKey,
                classes: classesNow(),
            });
        }
    }

    const queryLeft = termKey(problem.query[0]);
    const queryRight = termKey(problem.query[1]);
    const queryEqual =
        uf.find(indexOf.get(queryLeft) as number) === uf.find(indexOf.get(queryRight) as number);
    events.push({
        kind: "query",
        left: queryLeft,
        right: queryRight,
        equal: queryEqual,
        classes: classesNow(),
    });
    const classes = classesNow();
    events.push({ kind: "done", equal: queryEqual, satisfiable, classes });
    return { satisfiable, queryEqual, classes, events };
}

function renderTerms(
    classes: string[][],
    table: Map<string, Term>,
    states: Map<string, EntityState>,
): {
    entities: VisualEntity[];
    edges: VisualEdge[];
} {
    const keys = [...table.keys()].sort();
    const idOf = new Map<string, string>(keys.map((key, index) => [key, `term-${index}`]));
    const classOf = new Map<string, number>();
    classes.forEach((group, index) => {
        for (const key of group) classOf.set(key, index);
    });
    const entities: VisualEntity[] = keys.map((key) => ({
        id: idOf.get(key) as string,
        type: "node",
        label: key,
        value: key,
        state: states.get(key) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { class: classOf.get(key) ?? 0 },
    }));
    const edges: VisualEdge[] = [];
    for (const key of keys) {
        const term = table.get(key) as Term;
        term.args.forEach((argument, position) => {
            edges.push({
                id: `arg-${idOf.get(key)}-${position}`,
                sourceId: idOf.get(key) as string,
                targetId: idOf.get(termKey(argument)) as string,
                label: "",
                state: "idle",
                directed: true,
            });
        });
    }
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const problem =
        input && typeof input === "object" && Array.isArray((input as CongruenceProblem).equalities)
            ? (input as CongruenceProblem)
            : defaultProblem;
    const solution = solveCongruence(problem);

    const table = new Map<string, Term>();
    for (const [left, right] of [...problem.equalities, ...problem.disequalities, problem.query]) {
        collectTerms(left, table);
        collectTerms(right, table);
    }

    let step = 0;
    const emit = (
        classes: string[][],
        states: Map<string, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const rendered = renderTerms(classes, table, states);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: rendered.entities,
            edges: rendered.edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { classes: classes.length, ...extra },
        };
        step += 1;
        return frame;
    };

    for (const event of solution.events) {
        if (event.kind === "start") {
            yield emit(
                event.classes,
                new Map(),
                "Start with every ground subterm in its own class.",
                0,
                {
                    terms: event.classes.length,
                },
            );
        } else if (event.kind === "merge-equality") {
            yield emit(
                event.classes,
                new Map([
                    [event.left, "comparing"],
                    [event.right, "highlight"],
                ]),
                `Merge the asserted equality ${event.left} = ${event.right}.`,
                1,
                { reason: "equality" },
            );
        } else if (event.kind === "compare") {
            yield emit(
                event.classes,
                new Map([
                    [event.left, "comparing"],
                    [event.right, "highlight"],
                ]),
                `Compare ${event.left} with ${event.right}: arguments ${event.congruent ? "match" : "differ"}.`,
                2,
                { congruent: event.congruent },
            );
        } else if (event.kind === "merge-congruence") {
            yield emit(
                event.classes,
                new Map([
                    [event.left, "path"],
                    [event.right, "path"],
                ]),
                `Congruence merges ${event.left} with ${event.right}.`,
                3,
                { reason: "congruence" },
            );
        } else if (event.kind === "fixpoint") {
            yield emit(
                event.classes,
                new Map(),
                "No congruent pair remains: the closure is at a fixpoint.",
                4,
                {
                    classes: event.classes.length,
                },
            );
        } else if (event.kind === "violated") {
            yield emit(
                event.classes,
                new Map([
                    [event.left, "error"],
                    [event.right, "error"],
                ]),
                `Disequality ${event.left} ≠ ${event.right} was forced equal: unsatisfiable.`,
                1,
                { satisfiable: false },
            );
        } else if (event.kind === "query") {
            yield emit(
                event.classes,
                new Map([
                    [event.left, "highlight"],
                    [event.right, "highlight"],
                ]),
                `Query ${event.left} = ${event.right} is ${event.equal ? "entailed" : "not entailed"}.`,
                5,
                { equal: event.equal },
            );
        } else {
            const states = new Map<string, EntityState>();
            for (const group of event.classes) {
                for (const key of group) states.set(key, "sorted");
            }
            yield emit(
                event.classes,
                states,
                `Done: query is ${event.equal ? "equal" : "not equal"} and the assertions are ${event.satisfiable ? "satisfiable" : "unsatisfiable"}.`,
                6,
                { equal: event.equal, satisfiable: event.satisfiable },
            );
        }
    }
}

const module: AlgorithmModule = {
    id: "congruence-closure",
    name: "Congruence Closure",
    category: "searching",
    complexity: { time: "O(t² log t)", space: "O(t)" },
    defaultInput: defaultProblem,
    visualType: "graph",
    run,
    pseudocode: [
        "start with every ground subterm in its own equivalence class",
        "merge the two sides of each asserted equality and note violated disequalities",
        "for each pair of terms with the same function symbol, compare their arguments",
        "if the arguments are pairwise equal, merge the two terms",
        "repeat the congruence merges until no class changes",
        "answer the query: equal iff both sides share a class",
        "done: return the query decision and the final classes",
    ],
    education: {
        intuition:
            "Uninterpreted functions have only one law: equal inputs give equal outputs. Congruence closure is the smallest equivalence relation on terms that obeys that law and contains the asserted equalities. Deciding a query then reduces to checking class membership.",
        invariants: [
            "The classes always contain every asserted equality.",
            "If two terms are in one class, their arguments are in one class for each position.",
            "The number of classes only decreases, so the loop terminates.",
        ],
        correctness:
            "Each merge is justified either by an assertion or by congruence, so every derived equality holds in every model. At the fixpoint, the quotient by the classes is itself a valid model: interpreting each class as one value and each function symbol by its class map satisfies all equalities and keeps distinct classes distinct. Hence the query is entailed exactly when its sides share a class, and a merged disequality means no model exists.",
        complexityRationale:
            "There are t ground terms. Each congruence round compares every same-symbol pair, which is O(t²) comparisons, and each successful merge reduces the class count, so there are at most t rounds. Union-find operations cost near-constant amortized time, giving O(t² log t) with the comparison sort of keys.",
        uses: [
            "SMT solvers for the theory of uninterpreted functions and equality",
            "Type checking and optimizing compilers for common subexpression elimination",
            "Verification of abstract data types and rewrite systems",
        ],
        references: [
            "Nelson and Oppen, Fast Decision Procedures Based on Congruence Closure, Journal of the ACM, 1980",
            "Downey, Sethi and Tarjan, Variations on the Common Subexpression Problem, Journal of the ACM, 1980",
        ],
        workedExample:
            "From a = b, f(a) = c, f(b) = d, congruence sees that f(a) and f(b) have equal arguments and merges them. Then c and d are in one class transitively, so the query c = d is entailed.",
    },
};

export default module;
