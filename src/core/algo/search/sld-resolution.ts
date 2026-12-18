/**
 * sld-resolution.ts – SLD Resolution (Logic-Programming Search)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SLD resolution answers a query against a logic program by treating the query
 * as a list of goals. It picks the leftmost goal, tries program clauses whose
 * head predicate matches, unifies the goal with a fresh copy of the head, and
 * replaces the goal with the clause body. A choice point remembers the
 * substitution so that failure or a completed answer can undo it and try the
 * next clause. The search is depth-first with chronological backtracking, the
 * execution model behind Prolog.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d) worst – branching over clauses to depth d
 *   Space: O(d) for the goal stack, substitution, and trail
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The clause being tried is YELLOW (active).
 *   - Failed attempts are RED (error); successful answers are GREEN (path).
 *   - Earlier successful nodes stay PINK (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Complete for Horn clauses when the search tree is finite.
 *   - The trail makes backtracking an O(1) undo per binding.
 *   - Leftmost selection plus clause order fixes a deterministic search.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Term {
    name: string;
    args: Term[];
}

interface ClauseInput {
    head: string;
    body?: string[];
}

interface SldTask {
    program?: ClauseInput[];
    query?: string;
    maxNodes?: number;
}

interface Clause {
    head: Term;
    body: Term[];
    index: number;
}

interface TreeNode {
    id: number;
    parent: number | null;
    label: string;
}

function isVariable(term: Term): boolean {
    return term.args.length === 0 && /^[A-Z]/.test(term.name);
}

function parseTerm(text: string): Term {
    let index = 0;
    const skip = (): void => {
        while (text[index] === " ") index += 1;
    };
    const parseOne = (): Term => {
        skip();
        let name = "";
        while (index < text.length && /[A-Za-z0-9_]/.test(text[index] as string)) {
            name += text[index];
            index += 1;
        }
        if (name.length === 0) throw new Error("expected a term");
        skip();
        const args: Term[] = [];
        if (text[index] === "(") {
            index += 1;
            while (true) {
                args.push(parseOne());
                skip();
                if (text[index] === ",") {
                    index += 1;
                    continue;
                }
                if (text[index] === ")") {
                    index += 1;
                    break;
                }
                throw new Error("expected , or )");
            }
        }
        return { name, args };
    };
    const term = parseOne();
    skip();
    if (index !== text.length) throw new Error("trailing input");
    return term;
}

function termToString(term: Term): string {
    return term.args.length === 0
        ? term.name
        : `${term.name}(${term.args.map(termToString).join(", ")})`;
}

function makeNodes(nodes: TreeNode[], states: Map<number, EntityState>): VisualEntity[] {
    return nodes.map((node) => ({
        id: `node-${node.id}`,
        type: "node" as const,
        label: node.label,
        value: node.id,
        state: states.get(node.id) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: node.parent === null ? "none" : `node-${node.parent}` },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SldTask | null) ?? {};
    const rawProgram =
        Array.isArray(task.program) && task.program.length > 0
            ? task.program
            : [
                  { head: "parent(tom, bob)" },
                  { head: "parent(bob, ann)" },
                  { head: "parent(bob, pat)" },
                  { head: "ancestor(X, Y)", body: ["parent(X, Y)"] },
                  { head: "ancestor(X, Y)", body: ["parent(X, Z)", "ancestor(Z, Y)"] },
              ];
    const queryText = typeof task.query === "string" ? task.query : "ancestor(tom, ann)";
    const maxNodes =
        typeof task.maxNodes === "number" ? Math.max(10, Math.trunc(task.maxNodes)) : 300;

    const clauses: Clause[] = [];
    rawProgram.forEach((clause, index) => {
        try {
            clauses.push({
                head: parseTerm(clause.head),
                body: (clause.body ?? []).map(parseTerm),
                index,
            });
        } catch {
            // Skip a malformed clause rather than throwing.
        }
    });
    let query: Term;
    try {
        query = parseTerm(queryText);
    } catch {
        query = parseTerm("ancestor(tom, ann)");
    }

    const substitution = new Map<string, Term>();
    const trail: string[] = [];
    const walk = (term: Term): Term => {
        let current = term;
        while (isVariable(current)) {
            const bound = substitution.get(current.name);
            if (bound === undefined) break;
            current = bound;
        }
        return current;
    };
    const unify = (a: Term, b: Term): boolean => {
        const x = walk(a);
        const y = walk(b);
        if (isVariable(x) && isVariable(y) && x.name === y.name) return true;
        if (isVariable(x)) {
            substitution.set(x.name, y);
            trail.push(x.name);
            return true;
        }
        if (isVariable(y)) {
            substitution.set(y.name, x);
            trail.push(y.name);
            return true;
        }
        if (x.name !== y.name || x.args.length !== y.args.length) return false;
        for (let i = 0; i < x.args.length; i += 1) {
            if (!unify(x.args[i] as Term, y.args[i] as Term)) return false;
        }
        return true;
    };
    const undo = (mark: number): void => {
        while (trail.length > mark) {
            substitution.delete(trail.pop() as string);
        }
    };
    const resolve = (term: Term): Term => {
        const root = walk(term);
        return { name: root.name, args: root.args.map(resolve) };
    };

    let fresh = 0;
    const freshCopy = (term: Term, suffix: string, names: Map<string, string>): Term => {
        if (isVariable(term)) {
            if (!names.has(term.name)) names.set(term.name, `${term.name}#${suffix}`);
            return { name: names.get(term.name) as string, args: [] };
        }
        return { name: term.name, args: term.args.map((arg) => freshCopy(arg, suffix, names)) };
    };

    const nodes: TreeNode[] = [{ id: 0, parent: null, label: `query: ${termToString(query)}` }];
    const states = new Map<number, EntityState>();
    const answers = new Set<string>();
    let step = 0;
    let nodeLimitHit = false;

    const addNode = (parent: number, label: string, state: EntityState): number => {
        const id = nodes.length;
        nodes.push({ id, parent, label });
        states.set(id, state);
        return id;
    };

    const substitutionText = (): string =>
        [...substitution.entries()]
            .map(([name, term]) => `${name}=${termToString(term)}`)
            .join(", ");

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(nodes, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                answers: [...answers].sort().join(";"),
                answerCount: answers.size,
                substitution: substitutionText(),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`SLD resolution for ${termToString(query)} with ${clauses.length} clause(s).`, 0);

    function* solve(goals: Term[], parent: number): Generator<VisualFrame, void, unknown> {
        if (nodes.length >= maxNodes) {
            nodeLimitHit = true;
            yield emit("Node limit reached; stop the search.", 6, { limit: true });
            return;
        }
        if (goals.length === 0) {
            const answer = termToString(resolve(query));
            answers.add(answer);
            addNode(parent, `answer: ${answer}`, "path");
            yield emit(`Goal list is empty: answer ${answer}.`, 5, { answer });
            return;
        }
        const goal = goals[0] as Term;
        yield emit(`Select the leftmost goal ${termToString(resolve(goal))}.`, 1, {
            goal: termToString(resolve(goal)),
        });

        for (let ci = 0; ci < clauses.length; ci += 1) {
            if (nodes.length >= maxNodes) {
                nodeLimitHit = true;
                yield emit("Node limit reached; stop expanding this branch.", 6, { limit: true });
                return;
            }
            const clause = clauses[ci] as Clause;
            const mark = trail.length;
            const suffix = String(fresh);
            fresh += 1;
            const names = new Map<string, string>();
            const head = freshCopy(clause.head, suffix, names);
            const body = clause.body.map((term) => freshCopy(term, suffix, names));
            const attempt = addNode(
                parent,
                `#${clause.index}: ${termToString(head)}${body.length > 0 ? ` :- ${body.map(termToString).join(", ")}` : ""}`,
                "active",
            );
            yield emit(
                `Try clause ${ci}: ${termToString(head)}${body.length > 0 ? ` :- ${body.map(termToString).join(", ")}` : ""}.`,
                2,
                { clause: ci },
            );
            if (unify(goal, head)) {
                states.set(attempt, "visited");
                yield emit(`Unify ${termToString(goal)} with ${termToString(head)}: success.`, 3, {
                    clause: ci,
                });
                const nextGoals = [...body, ...goals.slice(1)];
                yield emit(`Replace the goal by the body; ${nextGoals.length} goal(s) remain.`, 4, {
                    clause: ci,
                });
                yield* solve(nextGoals, attempt);
            } else {
                states.set(attempt, "error");
                yield emit(`Unify ${termToString(goal)} with ${termToString(head)}: failure.`, 3, {
                    clause: ci,
                });
            }
            undo(mark);
            if (ci + 1 < clauses.length) {
                yield emit("Undo the bindings and backtrack to the next clause.", 5, {
                    clause: ci,
                });
            }
        }
    }

    yield* solve([query], 0);

    yield emit(
        `${answers.size} distinct answer(s)${nodeLimitHit ? " before the node limit" : ""}: ${[...answers].sort().join("; ") || "none"}.`,
        6,
        { done: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat the query as a to-do list of goals. Take the first goal, find a clause whose head can be made equal to it by binding variables, and replace the goal with that clause's body. Keep a trail of bindings so that when a branch fails or finishes, you can undo exactly those bindings and try the next clause.",
        invariants: [
            "The current goal list is the resolvent of the query with the clauses chosen so far.",
            "The substitution on the trail is exactly the composition of the chosen clauses.",
            "Every choice point has an undo mark at the start of its clause attempt.",
        ],
        correctness:
            "SLD resolution is a sound and complete proof procedure for definite (Horn) clauses. Soundness follows because each step is a resolvent: the new goal list is logically implied by the old one under the mgu. Completeness follows because a fair depth-first traversal of the finite search tree visits every derivation; if a refutation exists, some branch reaches the empty goal list. Chronological backtracking restores the exact prior state, so no derivation is lost.",
        complexityRationale:
            "The search tree has branching factor equal to the number of clauses and depth equal to the derivation length, giving O(b^d) worst-case time. Each recursive level stores a goal list, a choice point, and its trail entries, so the stack uses O(d) space; the substitution and trail together hold at most one binding per variable level.",
        uses: [
            "Prolog and Datalog query evaluation",
            "Type inference and logic-based expert systems",
            "Teaching unification and backtracking in one model",
        ],
        references: [
            "Kowalski, Logic for Problem Solving, North-Holland, 1979",
            "Lloyd, Foundations of Logic Programming, Springer, 1987",
            "Robinson, A Machine-Oriented Logic Based on the Resolution Principle, Journal of the ACM, 1965",
        ],
        workedExample:
            "For query ancestor(tom, ann) with parent facts and the rules ancestor(X,Y) :- parent(X,Y) and ancestor(X,Y) :- parent(X,Z), ancestor(Z,Y), the first rule binds X=tom, Y=ann and fails on parent(tom, ann). The second rule binds Z=bob, resolves ancestor(bob, ann), and the first rule then succeeds with parent(bob, ann).",
    },
    id: "sld-resolution",
    name: "SLD Resolution",
    category: "searching",
    complexity: { time: "O(b^d) worst", space: "O(d)" },
    defaultInput: {
        program: [
            { head: "parent(tom, bob)" },
            { head: "parent(bob, ann)" },
            { head: "parent(bob, pat)" },
            { head: "ancestor(X, Y)", body: ["parent(X, Y)"] },
            { head: "ancestor(X, Y)", body: ["parent(X, Z)", "ancestor(Z, Y)"] },
        ],
        query: "ancestor(tom, ann)",
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with the query as the goal list and an empty substitution",
        "while the goal list is non-empty, select its leftmost goal",
        "try the next program clause whose head predicate matches",
        "unify the goal with a fresh copy of the clause head",
        "on success, replace the goal by the clause body",
        "if the goal list empties, report the answer substitution, otherwise undo and backtrack",
        "done: report every answer, or failure if none",
    ],
};

export default module;
