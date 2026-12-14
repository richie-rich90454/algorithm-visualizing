/**
 * lambda-lifting.ts - Lambda Lifting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Nested functions that capture variables from an enclosing scope are awkward
 * to compile: the inner code depends on a stack frame that may not exist when
 * it runs. Lambda lifting removes the nesting. A variable that a function uses
 * but does not define (a free variable) is turned into an extra parameter, and
 * every call site passes it explicitly. After lifting no function refers to
 * anything but its own parameters and true globals, so every function can be a
 * top-level closure-free routine.
 *
 * Free variables flow outward: if a callee needs v and the caller does not
 * already have v as a parameter or global, then v becomes free in the caller
 * too, and so on up the call chain. The algorithm therefore iterates to a fixed
 * point before rewriting the signatures and the calls.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · V) for E call edges and V distinct variables (fixed point)
 *   Space: O(F · V) for the free sets of the F functions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per function shows its parameters and its free set.
 *   - The functions of the current edge are YELLOW (comparing).
 *   - A function with free variables is BLUE (visited); a clean one is GRAY.
 *   - meta carries every parameter list and free set.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface SourceFn {
    name: string;
    params: string[];
    uses: string[];
    calls: string[];
}

interface Task {
    globals: string[];
    functions: SourceFn[];
}

const DEFAULT_TASK: Task = {
    globals: [],
    functions: [
        { name: "main", params: [], uses: [], calls: ["outer"] },
        { name: "outer", params: ["x"], uses: ["x"], calls: ["inner"] },
        { name: "inner", params: ["y"], uses: ["x", "y", "z"], calls: [] },
    ],
};

function cloneDefaults(): SourceFn[] {
    return DEFAULT_TASK.functions.map((fn) => ({
        name: fn.name,
        params: [...fn.params],
        uses: [...fn.uses],
        calls: [...fn.calls],
    }));
}

function strings(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function normalize(input: unknown): Task {
    const task = (input as { globals?: unknown; functions?: unknown } | null) ?? {};
    const globals = Array.isArray(task.globals) ? strings(task.globals) : [...DEFAULT_TASK.globals];
    const functions: SourceFn[] = [];
    if (Array.isArray(task.functions)) {
        for (const entry of task.functions as Array<Record<string, unknown>>) {
            if (!entry || typeof entry.name !== "string") continue;
            functions.push({
                name: entry.name,
                params: strings(entry.params),
                uses: strings(entry.uses),
                calls: strings(entry.calls),
            });
        }
    }
    return { globals, functions: functions.length > 0 ? functions : cloneDefaults() };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { globals, functions } = normalize(input);
    const params = new Map<string, string[]>(functions.map((fn) => [fn.name, [...fn.params]]));
    const free = new Map<string, Set<string>>(
        functions.map((fn) => [
            fn.name,
            new Set(fn.uses.filter((v) => !fn.params.includes(v) && !globals.includes(v))),
        ]),
    );
    const calls = new Map<string, string[]>(functions.map((fn) => [fn.name, [...fn.calls]]));

    let step = 0;
    let active: string[] = [];

    const sortedFree = (name: string): string[] => [...(free.get(name) ?? [])].sort();
    const cellState = (name: string): EntityState =>
        active.includes(name) ? "comparing" : (free.get(name)?.size ?? 0) > 0 ? "visited" : "idle";

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = functions.map((fn, index) => ({
            id: `fn-${fn.name}`,
            type: "cell" as const,
            label: `${fn.name}(${(params.get(fn.name) ?? []).join(",")}) free{${sortedFree(fn.name).join(",")}}`,
            value: free.get(fn.name)?.size ?? 0,
            state: cellState(fn.name),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 0,
                col: index,
                params: (params.get(fn.name) ?? []).length,
                free: free.get(fn.name)?.size ?? 0,
            },
        }));
        const meta: Record<string, MetaValue> = {
            rows: 1,
            cols: functions.length,
            globals: [...globals],
            params: Object.fromEntries([...params].map(([key, value]) => [key, value.slice()])),
            free: Object.fromEntries([...free].map(([key, value]) => [key, [...value].sort()])),
            ...extra,
        };
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
    };

    yield frame(`Read ${functions.length} function(s) and ${globals.length} global variable(s).`, 0);

    for (const fn of functions) {
        yield frame(
            `Direct free variables of ${fn.name}: ${sortedFree(fn.name).join(", ") || "none"} (uses minus parameters minus globals).`,
            1,
            { fn: fn.name },
        );
    }

    let changed = true;
    while (changed) {
        changed = false;
        yield frame("Propagate free variables outward along the call edges.", 2);
        for (const caller of functions) {
            for (const calleeName of calls.get(caller.name) ?? []) {
                active = [caller.name, calleeName];
                yield frame(
                    `Edge ${caller.name} -> ${calleeName}: callee is free in {${sortedFree(calleeName).join(", ")}}.`,
                    3,
                    { caller: caller.name, callee: calleeName },
                );
                for (const variable of sortedFree(calleeName)) {
                    const inScope =
                        (params.get(caller.name) ?? []).includes(variable) ||
                        globals.includes(variable) ||
                        (free.get(caller.name)?.has(variable) ?? false);
                    if (inScope) continue;
                    free.get(caller.name)?.add(variable);
                    changed = true;
                    yield frame(
                        `${variable} is not in the scope of ${caller.name}, so add it to its free set.`,
                        4,
                        { fn: caller.name, variable },
                    );
                }
            }
        }
    }

    for (const fn of functions) {
        for (const variable of sortedFree(fn.name)) {
            const list = params.get(fn.name) as string[];
            if (!list.includes(variable)) list.push(variable);
        }
        active = [fn.name];
        yield frame(`Lift ${fn.name}: parameters become (${(params.get(fn.name) ?? []).join(", ")}).`, 5, {
            fn: fn.name,
        });
    }

    for (const caller of functions) {
        for (const calleeName of calls.get(caller.name) ?? []) {
            active = [caller.name, calleeName];
            yield frame(
                `Rewrite the call ${caller.name} -> ${calleeName} to pass (${sortedFree(calleeName).join(", ")}).`,
                6,
                { caller: caller.name, callee: calleeName },
            );
        }
    }

    active = [];
    const leftover = functions.flatMap((fn) =>
        fn.uses.filter((v) => !(params.get(fn.name) ?? []).includes(v) && !globals.includes(v)),
    );
    yield frame(
        leftover.length === 0
            ? "Done: every variable reference is now a parameter or a global."
            : `Done with ${leftover.length} unresolved reference(s): ${leftover.join(", ")}.`,
        7,
        { leftover },
    );
}

const module: AlgorithmModule = {
    id: "lambda-lifting",
    name: "Lambda Lifting",
    category: "compilers",
    complexity: { time: "O(E·V)", space: "O(F·V)" },
    defaultInput: { globals: [...DEFAULT_TASK.globals], functions: cloneDefaults() },
    visualType: "grid",
    run,
    pseudocode: [
        "read the global variables and the function definitions",
        "for each function, free <- uses minus its own parameters minus globals",
        "repeat until no free set changes",
        "for each call edge from caller to callee",
        "if a variable free in the callee is not in the caller's scope, add it to the caller's free set",
        "add every free variable to the function's parameter list",
        "rewrite each call to pass the callee's free variables as extra arguments",
        "done: no function references a non-parameter, non-global variable",
    ],
    education: {
        intuition:
            "A nested function that reads a variable from its enclosing scope is a closure, and closures need hidden state. Lambda lifting makes the dependency explicit: the captured variable becomes an ordinary parameter, and the caller supplies it. Variables bubble outward along call edges until each one is either a parameter of the function that uses it or a genuine global, after which no function needs a surrounding frame.",
        invariants: [
            "Free sets only grow during propagation, so the fixed point terminates.",
            "A variable free in a callee is eventually a parameter of every caller that cannot already see it.",
            "After lifting, every use is covered by a parameter or a global.",
            "A call passes exactly the free variables of its callee.",
        ],
        correctness:
            "The propagation is a monotone closure over the relation 'caller must supply what its callee needs'. Because each free set is finite and only grows, the loop stops at the least fixed point. At that point, for any callee free variable v and any caller that cannot see v directly, v is added to the caller's free set, so after the lift every caller has v as a parameter. Appending the callee's free variables to each call therefore supplies every captured value, and the original parameter order is preserved, so the rewritten program is behavior-preserving and closure-free.",
        complexityRationale:
            "Each of the V variables can be added to each of the F free sets at most once, and each addition may trigger a rescan of the E call edges, giving O(E·V) worst-case time. Storing one set per function is O(F·V) space.",
        uses: [
            "Compiling functional languages to first-order code",
            "Removing closures before inlining and specialization",
            "Preparing nested procedures for C-like back ends",
            "Teaching scope, capture, and parameter passing",
        ],
        references: [
            "T. Johnsson, Lambda Lifting: Transforming Programs to Recursive Equations, FPCA 1985",
            "S. L. Peyton Jones, The Implementation of Functional Programming Languages, Chapter 6",
            "G. Steele, Rabbit: A Compiler for Scheme, MIT AI Memo 474, 1978",
        ],
        workedExample:
            "With main() calling outer(x) calling inner(y), and inner using x, y, and z: inner is directly free in {x, z} because y is its parameter. Propagating to outer, x is already a parameter but z is not, so z joins outer's free set. main then receives z from outer. After lifting, inner takes (y, x, z), outer takes (x, z), and main takes (z), and each call passes the extra arguments.",
    },
};

export default module;
