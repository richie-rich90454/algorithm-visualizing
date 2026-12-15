/**
 * closure-conversion.ts - Closure Conversion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A nested function may mention variables that are not its parameters or
 * locals. Those variables are free in the function, and a compiled closure
 * must carry their values with it. Closure conversion computes the free set of
 * every function bottom-up:
 *
 *   free(f) = (uses(f) union free(g) for nested g) minus params(f) minus locals(f)
 *
 * It then builds one environment record per function from its free set and
 * rewrites each free reference v inside f to env(f).v. The result is a flat
 * program: every function takes a single extra environment argument and reads
 * captured values through it instead of through lexical scope.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(F * V + E) for F functions, V distinct names, and E references
 *   Space: O(F * V) for the free sets and the emitted frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per (function, variable) pair; rows are functions,
 *     columns are the variables that appear anywhere in the program.
 *   - The function being processed is YELLOW (comparing).
 *   - Captured variables are PINK (highlight); parameters and locals are BLUE
 *     (visited).
 *   - meta carries the free sets, the environment of each function, and the
 *     rewritten references.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Fn {
    name: string;
    params: string[];
    locals: string[];
    uses: string[];
    nested: string[];
}

const DEFAULT_FUNCTIONS: Fn[] = [
    { name: "main", params: ["x"], locals: ["outer"], uses: ["x"], nested: ["inner"] },
    { name: "inner", params: ["y"], locals: [], uses: ["outer", "x", "y"], nested: [] },
];

function cleanNames(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const names: string[] = [];
    for (const entry of value) {
        if (typeof entry === "string" && entry.length > 0 && !names.includes(entry)) names.push(entry);
    }
    return names;
}

function normalize(input: unknown): Fn[] {
    const task = (input as { functions?: unknown } | null) ?? {};
    const raw = Array.isArray(task.functions) ? task.functions : [];
    const parsed: Fn[] = [];
    for (const entry of raw) {
        if (!entry || typeof entry !== "object") continue;
        const fn = entry as { name?: unknown; params?: unknown; locals?: unknown; uses?: unknown; nested?: unknown };
        const name = typeof fn.name === "string" && fn.name.length > 0 ? fn.name : `f${parsed.length}`;
        if (parsed.some((existing) => existing.name === name)) continue;
        parsed.push({
            name,
            params: cleanNames(fn.params),
            locals: cleanNames(fn.locals),
            uses: cleanNames(fn.uses),
            nested: cleanNames(fn.nested),
        });
        if (parsed.length >= 8) break;
    }
    if (parsed.length === 0) {
        return DEFAULT_FUNCTIONS.map((fn) => ({
            name: fn.name,
            params: [...fn.params],
            locals: [...fn.locals],
            uses: [...fn.uses],
            nested: [...fn.nested],
        }));
    }
    const names = new Set(parsed.map((fn) => fn.name));
    return parsed.map((fn) => ({ ...fn, nested: fn.nested.filter((name) => names.has(name)) }));
}

function depthOf(functions: Fn[], name: string, seen: Set<string> = new Set()): number {
    if (seen.has(name)) return 0;
    seen.add(name);
    const parent = functions.find((fn) => fn.nested.includes(name));
    return parent ? 1 + depthOf(functions, parent.name, seen) : 0;
}

const sorted = (values: Iterable<string>): string[] => [...values].sort();

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const functions = normalize(input);
    const variables = sorted(new Set(functions.flatMap((fn) => [...fn.params, ...fn.locals, ...fn.uses])));
    const byName = new Map(functions.map((fn) => [fn.name, fn]));
    const free = new Map<string, Set<string>>(functions.map((fn) => [fn.name, new Set<string>()]));
    const envs: Record<string, string[]> = {};
    const rewrites: string[] = [];
    let order: Fn[] = [];
    let active = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        functions.forEach((fn, row) => {
            const bound = new Set([...fn.params, ...fn.locals]);
            const captured = free.get(fn.name) ?? new Set<string>();
            variables.forEach((variable, col) => {
                let state: EntityState = "unvisited";
                if (row === active) state = "comparing";
                else if (captured.has(variable)) state = "highlight";
                else if (bound.has(variable)) state = "visited";
                else if (fn.uses.includes(variable)) state = "idle";
                entities.push({
                    id: `cell-${fn.name}-${variable}`,
                    type: "cell",
                    label: bound.has(variable) ? `${variable}:bound` : captured.has(variable) ? `${variable}:free` : variable,
                    value: captured.has(variable) ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, function: fn.name, variable },
                });
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: functions.length,
                cols: variables.length,
                freeSets: Object.fromEntries(functions.map((fn) => [fn.name, sorted(free.get(fn.name) ?? [])])),
                envs: Object.fromEntries(Object.entries(envs).map(([name, values]) => [name, [...values]])),
                rewrites: [...rewrites],
                order: order.map((fn) => fn.name),
                ...extra,
            },
        };
    };

    yield frame(`${functions.length} function(s) and ${variables.length} distinct name(s); capture is computed bottom-up.`, 0);

    order = [...functions].sort((left, right) => depthOf(functions, right.name) - depthOf(functions, left.name));
    yield frame(`Process order (innermost first): ${order.map((fn) => fn.name).join(", ")}.`, 1);

    for (const fn of order) {
        active = functions.findIndex((candidate) => candidate.name === fn.name);
        const union = new Set(fn.uses);
        for (const child of fn.nested) {
            for (const variable of free.get(child) ?? []) union.add(variable);
        }
        yield frame(
            `${fn.name}: union of its own uses {${sorted(fn.uses).join(", ")}} and the free sets of {${fn.nested.join(", ") || "no nested functions"}} = {${sorted(union).join(", ")}}.`,
            2,
        );

        for (const variable of [...fn.params, ...fn.locals]) union.delete(variable);
        free.set(fn.name, union);
        yield frame(
            `${fn.name}: remove parameters {${fn.params.join(", ")}} and locals {${fn.locals.join(", ")}}; free = {${sorted(union).join(", ")}}.`,
            3,
        );

        envs[fn.name] = sorted(union);
        yield frame(`${fn.name}: environment holds [${envs[fn.name]!.join(", ")}] in sorted order.`, 4);
    }

    for (const fn of order) {
        const environment = envs[fn.name] ?? [];
        const captured = environment.filter((variable) => fn.uses.includes(variable));
        for (const variable of captured) rewrites.push(`${fn.name}: ${variable} -> env(${fn.name}).${variable}`);
        active = functions.findIndex((candidate) => candidate.name === fn.name);
        yield frame(
            `${fn.name}: rewrite ${captured.length} captured reference(s)${captured.length > 0 ? ` [${captured.join(", ")}]` : ""} through its environment.`,
            5,
        );
    }

    active = -1;
    yield frame(
        `Done: every function is closed; environments ${functions.map((fn) => `${fn.name}=[${(envs[fn.name] ?? []).join(",")}]`).join(", ")}.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "closure-conversion",
    name: "Closure Conversion",
    category: "compilers",
    complexity: { time: "O(F · V + E)", space: "O(F · V)" },
    defaultInput: { functions: DEFAULT_FUNCTIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: functions with parameters, locals, uses, and nested functions",
        "process functions from innermost to outermost",
        "free(f) <- uses(f) union free(g) for every nested g",
        "free(f) <- free(f) minus parameters(f) and locals(f)",
        "environment(f) <- the free variables of f in sorted order",
        "rewrite every free reference v inside f to environment(f).v",
        "done: each closure captures exactly its free variables",
    ],
    education: {
        intuition:
            "Lexical scope lets inner code see outer variables for free, but a compiled function is just a code pointer that may run after its defining scope is gone. Closure conversion makes the dependency explicit: each function gets one environment record holding the variables it actually captures, and every captured reference becomes a field access on that record. Creating a closure is then copying the environment, and calling it is passing the environment back in.",
        invariants: [
            "A name is free in a function exactly when it is used somewhere in the function's subtree and bound nowhere in that subtree.",
            "Processing inner functions first means a child's free set is final before its parent reads it.",
            "Every environment is a subset of the variables used in the function's subtree.",
            "After rewriting, no reference reaches a variable outside the current function's parameters, locals, or environment.",
        ],
        correctness:
            "The recursive equation free(f) = (uses(f) ∪ ⋃ free(g)) − params(f) − locals(f) is exactly the standard definition of free variables, computed by structural induction: a use in a nested function is free in f unless f itself binds it, and in that case f's environment carries it to the child. Because the recursion is well founded on the nesting tree, processing in decreasing depth assigns each set exactly once. Replacing each free v by env(f).v preserves the value read, since env(f) is populated with v from the enclosing scope at closure-creation time. The test checks the computed sets against a direct subtree computation, used-anywhere minus bound-anywhere, which is an independent formulation of the same predicate.",
        complexityRationale:
            "Each function unions the free sets of its children once, and every variable enters a set at most once per enclosing function, so the total work is bounded by the number of (function, variable) pairs plus the number of references. The grid of frames stores O(F * V) cell labels.",
        uses: [
            "Compiling lambdas in functional languages and JavaScript engines",
            "Lowering nested functions in Python, Ruby, and Scheme runtimes",
            "Representing callbacks and partially applied functions",
            "Intermediate representations that must be first-order before code generation",
        ],
        references: [
            "A. Appel, Compiling with Continuations, Cambridge University Press, 1992",
            "A. Aho, M. Lam, R. Sethi, J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 7",
            "Z. Shao and A. Appel, 'Space-efficient closure representations', LISP and Functional Programming, 1994",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 15",
        ],
        workedExample:
            "With main(x) binding a local outer and calling inner(y), and inner using outer, x, and y: inner is processed first. Its uses are {outer, x, y}, it has no nested functions, and removing its parameter y leaves free(inner) = {outer, x}. main is processed next: its own use is {x}, the child contributes {outer, x}, and removing main's parameter x and local outer leaves free(main) = {}. The environments are inner = [outer, x] and main = [], so inner captures two values and main captures none.",
    },
};

export default module;
