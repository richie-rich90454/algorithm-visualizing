/**
 * hindley-milner-inference.ts – Algorithm W for let-polymorphic types.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hindley-Milner inference assigns the most general type to an expression
 * without any annotations. It walks the syntax tree, giving every unknown a
 * fresh type variable, and unifies constraints as they appear: applying a
 * function forces its type to be an arrow whose result matches the argument.
 * A let binding generalizes the type of its value, so the bound name can be
 * used at several different types.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) with a naive substitution map, n = AST nodes
 *   Space: O(n) for the AST, environment, and substitutions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being inferred is YELLOW (comparing).
 *   - Nodes with a resolved type are GREEN (sorted).
 *   - A failed unification is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every inferred type is a substitution instance of the principal type.
 *   - Unification either succeeds with a most general unifier or fails.
 *   - The occurs check keeps the substitution acyclic.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Term =
    | { kind: "var"; name: string }
    | { kind: "lit"; value: number }
    | { kind: "bool"; value: boolean }
    | { kind: "lambda"; param: string; body: Term }
    | { kind: "app"; fn: Term; arg: Term }
    | { kind: "let"; name: string; value: Term; body: Term }
    | { kind: "if"; cond: Term; then: Term; else: Term }
    | { kind: "add"; left: Term; right: Term };

type Type =
    | { kind: "var"; id: number }
    | { kind: "int" }
    | { kind: "bool" }
    | { kind: "arrow"; from: Type; to: Type };

interface Scheme {
    vars: number[];
    type: Type;
}

interface Task {
    term?: Term;
}

const DEFAULT_TERM: Term = {
    kind: "let",
    name: "id",
    value: { kind: "lambda", param: "x", body: { kind: "var", name: "x" } },
    body: {
        kind: "if",
        cond: { kind: "app", fn: { kind: "var", name: "id" }, arg: { kind: "bool", value: true } },
        then: {
            kind: "add",
            left: { kind: "app", fn: { kind: "var", name: "id" }, arg: { kind: "lit", value: 1 } },
            right: { kind: "lit", value: 0 },
        },
        else: { kind: "lit", value: 0 },
    },
};

const termLabel = (term: Term): string => {
    switch (term.kind) {
        case "var":
            return term.name;
        case "lit":
            return String(term.value);
        case "bool":
            return String(term.value);
        case "lambda":
            return `λ${term.param}`;
        case "app":
            return "apply";
        case "let":
            return `let ${term.name}`;
        case "if":
            return "if";
        default:
            return "+";
    }
};

/**
 * The Hindley-Milner generator.
 *
 * @param input `{ term }` – an untyped expression tree.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const term = task.term ?? DEFAULT_TERM;

    const ids: string[] = [];
    const parentMap = new Map<string, string | null>();
    const termById = new Map<string, Term>();
    const idOf = new Map<Term, string>();
    const flatten = (node: Term, parent: string | null): void => {
        const id = `n${ids.length}`;
        ids.push(id);
        parentMap.set(id, parent);
        termById.set(id, node);
        idOf.set(node, id);
        if (node.kind === "lambda") {
            flatten(node.body, id);
        } else if (node.kind === "app") {
            flatten(node.fn, id);
            flatten(node.arg, id);
        } else if (node.kind === "let") {
            flatten(node.value, id);
            flatten(node.body, id);
        } else if (node.kind === "if") {
            flatten(node.cond, id);
            flatten(node.then, id);
            flatten(node.else, id);
        } else if (node.kind === "add") {
            flatten(node.left, id);
            flatten(node.right, id);
        }
    };
    flatten(term, null);

    const nodes = makeTreeNodes(parentMap, ids);
    for (const node of nodes) {
        const nodeTerm = termById.get(node.id.slice("node-".length));
        if (nodeTerm) {
            node.label = termLabel(nodeTerm);
        }
    }
    const edges = makeTreeEdges(parentMap, ids);
    const byId = new Map(nodes.map((node) => [node.id.slice("node-".length), node]));

    const substitution = new Map<number, Type>();
    let counter = 0;
    const fresh = (): Type => {
        counter += 1;
        return { kind: "var", id: counter };
    };
    const prune = (type: Type): Type => {
        let current = type;
        while (current.kind === "var") {
            const next = substitution.get(current.id);
            if (!next) {
                break;
            }
            current = next;
        }
        return current;
    };
    const show = (type: Type): string => {
        const names = new Map<number, string>();
        const go = (value: Type): string => {
            const pruned = prune(value);
            if (pruned.kind === "var") {
                if (!names.has(pruned.id)) {
                    names.set(pruned.id, `t${names.size}`);
                }
                return names.get(pruned.id) as string;
            }
            if (pruned.kind === "int") {
                return "int";
            }
            if (pruned.kind === "bool") {
                return "bool";
            }
            return `(${go(pruned.from)} -> ${go(pruned.to)})`;
        };
        return go(type);
    };
    const occurs = (id: number, type: Type): boolean => {
        const pruned = prune(type);
        if (pruned.kind === "var") {
            return pruned.id === id;
        }
        if (pruned.kind === "arrow") {
            return occurs(id, pruned.from) || occurs(id, pruned.to);
        }
        return false;
    };
    const unify = (left: Type, right: Type): void => {
        const a = prune(left);
        const b = prune(right);
        if (a.kind === "var" && b.kind === "var" && a.id === b.id) {
            return;
        }
        if (a.kind === "var") {
            if (occurs(a.id, b)) {
                throw new Error(`occurs check fails for ${show(a)} inside ${show(b)}`);
            }
            substitution.set(a.id, b);
            return;
        }
        if (b.kind === "var") {
            if (occurs(b.id, a)) {
                throw new Error(`occurs check fails for ${show(b)} inside ${show(a)}`);
            }
            substitution.set(b.id, a);
            return;
        }
        if (a.kind === "arrow" && b.kind === "arrow") {
            unify(a.from, b.from);
            unify(a.to, b.to);
            return;
        }
        if (a.kind === b.kind && a.kind !== "arrow") {
            return;
        }
        throw new Error(`cannot unify ${show(a)} with ${show(b)}`);
    };
    const freeVars = (type: Type, into: Set<number>): Set<number> => {
        const pruned = prune(type);
        if (pruned.kind === "var") {
            into.add(pruned.id);
        } else if (pruned.kind === "arrow") {
            freeVars(pruned.from, into);
            freeVars(pruned.to, into);
        }
        return into;
    };
    const generalize = (type: Type, env: Map<string, Scheme>): Scheme => {
        const envFree = new Set<number>();
        for (const scheme of env.values()) {
            const vars = freeVars(scheme.type, new Set());
            for (const quantified of scheme.vars) {
                vars.delete(quantified);
            }
            for (const variable of vars) {
                envFree.add(variable);
            }
        }
        const vars = [...freeVars(type, new Set())].filter((id) => !envFree.has(id));
        return { vars, type };
    };
    const instantiate = (scheme: Scheme): Type => {
        const mapping = new Map<number, Type>();
        for (const id of scheme.vars) {
            mapping.set(id, fresh());
        }
        const go = (type: Type): Type => {
            const pruned = prune(type);
            if (pruned.kind === "var") {
                return mapping.get(pruned.id) ?? pruned;
            }
            if (pruned.kind === "arrow") {
                return { kind: "arrow", from: go(pruned.from), to: go(pruned.to) };
            }
            return pruned;
        };
        return go(scheme.type);
    };

    let step = 0;
    const frame = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
        step += 1;
        return result;
    };

    function* infer(
        node: Term,
        env: Map<string, Scheme>,
        id: string,
    ): Generator<VisualFrame, Type, unknown> {
        const entity = byId.get(id);
        if (entity) {
            entity.state = "comparing";
        }
        const child = (target: Term): string => idOf.get(target) as string;

        switch (node.kind) {
            case "var": {
                const scheme = env.get(node.name);
                if (!scheme) {
                    throw new Error(`unbound variable ${node.name}`);
                }
                const type = instantiate(scheme);
                if (entity) {
                    entity.state = "sorted";
                }
                yield frame(`Variable ${node.name} instantiates to ${show(type)}.`, 2, {
                    node: id,
                    type: show(type),
                });
                return type;
            }
            case "lit": {
                if (entity) {
                    entity.state = "sorted";
                }
                yield frame(`Literal ${node.value} has type int.`, 3, { node: id, type: "int" });
                return { kind: "int" };
            }
            case "bool": {
                if (entity) {
                    entity.state = "sorted";
                }
                yield frame(`Literal ${node.value} has type bool.`, 3, { node: id, type: "bool" });
                return { kind: "bool" };
            }
            case "lambda": {
                const variable = fresh();
                yield frame(`Fresh type variable ${show(variable)} for parameter ${node.param}.`, 1, {
                    node: id,
                    variable: show(variable),
                });
                const childEnv = new Map(env);
                childEnv.set(node.param, { vars: [], type: variable });
                const body = yield* infer(node.body, childEnv, child(node.body));
                const type: Type = { kind: "arrow", from: variable, to: body };
                if (entity) {
                    entity.state = "sorted";
                }
                yield frame(`Lambda ${node.param} has type ${show(type)}.`, 4, {
                    node: id,
                    type: show(type),
                });
                return type;
            }
            case "app": {
                const fnType = yield* infer(node.fn, env, child(node.fn));
                const argType = yield* infer(node.arg, env, child(node.arg));
                const result = fresh();
                yield frame(`Fresh result variable ${show(result)} for the application.`, 1, {
                    node: id,
                    result: show(result),
                });
                unify(fnType, { kind: "arrow", from: argType, to: result });
                if (entity) {
                    entity.state = "sorted";
                }
                yield frame(
                    `Unify ${show(fnType)} with ${show(argType)} -> ${show(result)} gives ${show(result)}.`,
                    5,
                    { node: id, type: show(result) },
                );
                return result;
            }
            case "if": {
                const condType = yield* infer(node.cond, env, child(node.cond));
                unify(condType, { kind: "bool" });
                const thenType = yield* infer(node.then, env, child(node.then));
                const elseType = yield* infer(node.else, env, child(node.else));
                unify(thenType, elseType);
                if (entity) {
                    entity.state = "sorted";
                }
                yield frame(
                    `Condition ${show(condType)} is boolean and both branches unify to ${show(thenType)}.`,
                    6,
                    { node: id, type: show(thenType) },
                );
                return thenType;
            }
            case "add": {
                const leftType = yield* infer(node.left, env, child(node.left));
                const rightType = yield* infer(node.right, env, child(node.right));
                unify(leftType, { kind: "int" });
                unify(rightType, { kind: "int" });
                if (entity) {
                    entity.state = "sorted";
                }
                yield frame(`Both operands of + unify with int, so the sum is int.`, 7, {
                    node: id,
                    type: "int",
                });
                return { kind: "int" };
            }
            default: {
                const valueType = yield* infer(node.value, env, child(node.value));
                const scheme = generalize(valueType, env);
                yield frame(
                    `Generalize ${show(valueType)} to a scheme with ${scheme.vars.length} quantified variable(s).`,
                    8,
                    { node: id, scheme: show(scheme.type), quantified: scheme.vars.length },
                );
                const childEnv = new Map(env);
                childEnv.set(node.name, scheme);
                const bodyType = yield* infer(node.body, childEnv, child(node.body));
                if (entity) {
                    entity.state = "sorted";
                }
                yield frame(`Let ${node.name} has body type ${show(bodyType)}.`, 8, {
                    node: id,
                    type: show(bodyType),
                });
                return bodyType;
            }
        }
    }

    yield frame("Read the expression and start with an empty type environment.", 0, {
        nodes: ids.length,
    });

    try {
        const rootType = yield* infer(term, new Map(), ids[0] as string);
        yield frame(`Inferred principal type ${show(rootType)}.`, 9, {
            status: "ok",
            type: show(rootType),
        });
    } catch (error) {
        const rootEntity = byId.get(ids[0] as string);
        if (rootEntity) {
            rootEntity.state = "error";
        }
        yield frame(`Type error: ${(error as Error).message}.`, 9, {
            status: "error",
            message: (error as Error).message,
        });
    }
}

/** The Hindley-Milner module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Most types can be discovered instead of declared. Give every unknown a fresh type variable, then let each construct impose constraints: a function applied to an argument must have an arrow type. Solving those constraints with unification yields the most general type. Let bindings are special because the bound name can be reused at several types.",
        invariants: [
            "Every substitution maps a variable to a type that is more specific.",
            "Unification never creates a cyclic substitution because of the occurs check.",
            "Every inferred type is an instance of the principal type.",
        ],
        correctness:
            "Algorithm W is sound and complete for the Hindley-Milner type system. Soundness follows because each rule unifies only constraints that any valid typing must satisfy, so the returned type is consistent with all of them. Completeness follows because unification returns the most general unifier: if any typing exists, the principal type generalizes it, and let generalization quantifies exactly the variables not free in the environment so that each use can be instantiated independently. The occurs check rejects the only case where unification would produce an infinite type.",
        complexityRationale:
            "Each AST node performs a constant number of unifications, but each unification may traverse a type and the substitution map, which can grow with the number of nodes. The resulting bound is quadratic in the size of the expression, and the AST, environment, and substitutions all take linear space.",
        uses: [
            "Type inference in ML, Haskell, and Rust-like languages",
            "Teaching the core of polymorphic type systems",
            "Static analysis of functional programs",
        ],
        references: [
            "Milner, A Theory of Type Polymorphism in Programming, JCSS 17 (1978)",
            "Damas and Milner, Principal Type-Schemes for Functional Programs, POPL 1982",
            "Pierce, Types and Programming Languages, Chapter 22",
        ],
        workedExample:
            "For let id = λx. x in if (id true) then (id 1) + 0 else 0, the lambda infers a -> a. Generalizing gives a scheme over a, so id true is bool and id 1 is int. The condition checks against bool, the addition checks against int, and both branches agree on int, so the whole expression has type int.",
    },
    id: "hindley-milner-inference",
    name: "Hindley-Milner Inference",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { term: DEFAULT_TERM },
    visualType: "tree",
    run,
    pseudocode: [
        "read the expression and an empty type environment",
        "assign a fresh type variable wherever needed",
        "a variable gets an instantiated scheme from the environment",
        "a literal has the integer or boolean type",
        "a lambda gets an arrow from a fresh variable to its body type",
        "application unifies the function type with argument arrow result",
        "an if unifies the condition with boolean and both branches",
        "arithmetic unifies both operands with integer",
        "let generalizes the bound type and instantiates it at each use",
        "return the inferred type or report a unification failure",
    ],
};

export default module;
