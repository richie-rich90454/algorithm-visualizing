/**
 * defunctionalization.ts - Defunctionalization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A higher-order program passes functions around as values, which forces every
 * consumer to understand closures. Defunctionalization removes that: each
 * lambda becomes a data constructor carrying its captured environment, and
 * every application goes through a single first-order `apply` function that
 * matches on the constructor's tag.
 *
 *   (lambda x. body)   becomes   Lam_k(env)
 *   f a                becomes   apply(tag(f), a, env(f))
 *
 * The transformation is semantics preserving: the tag remembers which lambda
 * produced the value, and the environment remembers what its free variables
 * meant. The result uses only integers, tagged records, and one dispatcher, so
 * it can be analyzed by tools that know nothing about closures.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * E) for S evaluation steps and environment size E
 *   Space: O(S * E) for the environment copies along the evaluation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds one cell per lambda, labeled with its tag and parameter.
 *   - Row 1 holds one cell per runtime apply, labeled tag(argument).
 *   - Row 2 holds the result cell, filled once both evaluators finish.
 *   - The active constructor or apply is YELLOW (comparing); done ones GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Term =
    | { kind: "lam"; param: string; body: Term }
    | { kind: "app"; fn: Term; arg: Term }
    | { kind: "var"; name: string }
    | { kind: "int"; value: number };

const DEFAULT_PROGRAM: Term = {
    kind: "app",
    fn: {
        kind: "lam",
        param: "x",
        body: {
            kind: "app",
            fn: { kind: "lam", param: "y", body: { kind: "var", name: "x" } },
            arg: { kind: "int", value: 2 },
        },
    },
    arg: { kind: "int", value: 3 },
};

interface Budget {
    steps: number;
    exhausted: boolean;
}

function parseTerm(value: unknown, depth: number, budget: Budget): Term | null {
    if (depth > 12 || budget.steps <= 0 || !value || typeof value !== "object") return null;
    budget.steps -= 1;
    const node = value as Record<string, unknown>;
    if (node.kind === "int") {
        const number = Math.floor(Number(node.value));
        return Number.isFinite(number) ? { kind: "int", value: number } : null;
    }
    if (node.kind === "var") {
        return typeof node.name === "string" && node.name.length > 0 ? { kind: "var", name: node.name } : null;
    }
    if (node.kind === "lam") {
        const body = parseTerm(node.body, depth + 1, budget);
        return typeof node.param === "string" && node.param.length > 0 && body
            ? { kind: "lam", param: node.param, body }
            : null;
    }
    if (node.kind === "app") {
        const fn = parseTerm(node.fn, depth + 1, budget);
        const arg = parseTerm(node.arg, depth + 1, budget);
        return fn && arg ? { kind: "app", fn, arg } : null;
    }
    return null;
}

function normalize(input: unknown): Term {
    const task = (input as { program?: unknown } | null) ?? {};
    const parsed = parseTerm(task.program, 0, { steps: 64, exhausted: false });
    return parsed ?? DEFAULT_PROGRAM;
}

function collect(term: Term, lambdas: Term[], applications: Term[]): void {
    if (term.kind === "lam") {
        lambdas.push(term);
        collect(term.body, lambdas, applications);
    } else if (term.kind === "app") {
        applications.push(term);
        collect(term.fn, lambdas, applications);
        collect(term.arg, lambdas, applications);
    }
}

type HOValue =
    | { kind: "int"; value: number }
    | { kind: "closure"; tag: string; param: string; body: Term; env: Map<string, HOValue> };

type DefunValue =
    | { kind: "int"; value: number }
    | { kind: "closure"; tag: string; env: Map<string, DefunValue> };

interface Constructor {
    tag: string;
    param: string;
    body: Term;
}

interface ApplyRecord {
    tag: string;
    argument: string;
}

function spend(budget: Budget): boolean {
    if (budget.steps <= 0) {
        budget.exhausted = true;
        return false;
    }
    budget.steps -= 1;
    return true;
}

function evalHigherOrder(term: Term, env: Map<string, HOValue>, tags: Map<Term, string>, budget: Budget): HOValue {
    if (!spend(budget)) return { kind: "int", value: 0 };
    if (term.kind === "int") return { kind: "int", value: term.value };
    if (term.kind === "var") return env.get(term.name) ?? { kind: "int", value: 0 };
    if (term.kind === "lam") {
        return { kind: "closure", tag: tags.get(term) ?? "lam", param: term.param, body: term.body, env: new Map(env) };
    }
    const fn = evalHigherOrder(term.fn, env, tags, budget);
    const arg = evalHigherOrder(term.arg, env, tags, budget);
    if (fn.kind !== "closure") return fn;
    const next = new Map(fn.env);
    next.set(fn.param, arg);
    return evalHigherOrder(fn.body, next, tags, budget);
}

function applyDefun(
    tag: string,
    argument: DefunValue,
    env: Map<string, DefunValue>,
    constructors: Constructor[],
    tags: Map<Term, string>,
    log: ApplyRecord[],
    budget: Budget,
): DefunValue {
    if (!spend(budget)) return { kind: "int", value: 0 };
    const constructor = constructors.find((candidate) => candidate.tag === tag);
    log.push({ tag, argument: argument.kind === "int" ? String(argument.value) : argument.tag });
    if (!constructor) return { kind: "int", value: 0 };
    const next = new Map(env);
    next.set(constructor.param, argument);
    return evalDefun(constructor.body, next, constructors, tags, log, budget);
}

function evalDefun(
    term: Term,
    env: Map<string, DefunValue>,
    constructors: Constructor[],
    tags: Map<Term, string>,
    log: ApplyRecord[],
    budget: Budget,
): DefunValue {
    if (!spend(budget)) return { kind: "int", value: 0 };
    if (term.kind === "int") return { kind: "int", value: term.value };
    if (term.kind === "var") return env.get(term.name) ?? { kind: "int", value: 0 };
    if (term.kind === "lam") return { kind: "closure", tag: tags.get(term) ?? "lam", env: new Map(env) };
    const fn = evalDefun(term.fn, env, constructors, tags, log, budget);
    const arg = evalDefun(term.arg, env, constructors, tags, log, budget);
    if (fn.kind !== "closure") return fn;
    return applyDefun(fn.tag, arg, fn.env, constructors, tags, log, budget);
}

function show(value: HOValue | DefunValue): string {
    return value.kind === "int" ? String(value.value) : `${value.tag} closure`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const program = normalize(input);
    const lambdas: Term[] = [];
    const applications: Term[] = [];
    collect(program, lambdas, applications);
    const tags = new Map<Term, string>();
    lambdas.forEach((lambda, index) => tags.set(lambda, `lam${index}`));
    const constructors: Constructor[] = lambdas.map((lambda, index) => ({
        tag: `lam${index}`,
        param: lambda.kind === "lam" ? lambda.param : "x",
        body: lambda.kind === "lam" ? lambda.body : lambda,
    }));

    const log: ApplyRecord[] = [];
    const hoValue = evalHigherOrder(program, new Map(), tags, { steps: 500, exhausted: false });
    const defunBudget: Budget = { steps: 500, exhausted: false };
    const defunValue = evalDefun(program, new Map(), constructors, tags, log, defunBudget);
    const equal = show(hoValue) === show(defunValue);

    const slots = log.length;
    let activeRow = -1;
    let activeCol = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        constructors.forEach((constructor, index) => {
            let state: EntityState = "sorted";
            if (activeRow === 0 && activeCol === index) state = "comparing";
            entities.push({
                id: `constructor-${index}`,
                type: "cell" as const,
                label: `${constructor.tag}(${constructor.param})`,
                value: constructor.param,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, tag: constructor.tag },
            });
        });
        for (let index = 0; index < slots; index += 1) {
            const record = log[index];
            let state: EntityState = "idle";
            if (activeRow === 1 && activeCol === index) state = "comparing";
            else if (record && index < activeCol) state = "sorted";
            entities.push({
                id: `apply-${index}`,
                type: "cell" as const,
                label: record ? `${record.tag}(${record.argument})` : "?",
                value: record?.argument ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, tag: record?.tag ?? "" },
            });
        }
        entities.push({
            id: "result",
            type: "cell" as const,
            label:
                activeRow === 2
                    ? `ho ${show(hoValue)} | def ${show(defunValue)} | ${equal ? "equal" : "differ"}`
                    : activeRow === 1
                      ? `def ${show(defunValue)}`
                      : "?",
            value: activeRow === 2 ? 1 : 0,
            state: activeRow === 2 ? (equal ? "sorted" : "error") : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: 0, equal },
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 3,
                cols: Math.max(constructors.length, slots, 1),
                constructors: constructors.map((constructor) => `${constructor.tag}(${constructor.param})`),
                applicationSites: applications.length,
                applyLog: log.map((record) => `${record.tag}(${record.argument})`),
                higherOrderValue: show(hoValue),
                defunctionalizedValue: show(defunValue),
                equal,
                diverged: defunBudget.exhausted,
                ...extra,
            },
        };
    };

    yield frame("Read the higher-order program.", 0, {
        lambdas: lambdas.length,
        applications: applications.length,
    });
    yield frame(`Collect ${lambdas.length} lambda(s) and ${applications.length} application site(s).`, 1);

    for (let index = 0; index < constructors.length; index += 1) {
        activeRow = 0;
        activeCol = index;
        yield frame(`Tag lambda ${index} as ${constructors[index]?.tag} and keep its environment.`, 2, {
            tag: constructors[index]?.tag,
        });
    }

    activeRow = 1;
    activeCol = -1;
    yield frame("Rewrite every application as apply(tag, argument).", 3, {
        rewrites: applications.length,
        dispatcher: constructors.map((constructor) => `${constructor.tag} -> bind ${constructor.param}`),
    });

    for (let index = 0; index < slots; index += 1) {
        const record = log[index] as ApplyRecord;
        activeCol = index;
        yield frame(`apply sees ${record.tag}; dispatch on the tag.`, 4, { index, tag: record.tag });
        yield frame(`Bind ${record.argument} to the parameter of ${record.tag} and evaluate its body.`, 5, {
            index,
            argument: record.argument,
        });
    }

    activeRow = 1;
    activeCol = slots;
    yield frame(`The defunctionalized program evaluates to ${show(defunValue)}.`, 6);
    activeRow = 2;
    activeCol = 0;
    yield frame(
        `Closure evaluator ${show(hoValue)}; defunctionalized evaluator ${show(defunValue)}; ${equal ? "they agree" : "they differ"}.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "defunctionalization",
    name: "Defunctionalization",
    category: "compilers",
    complexity: { time: "O(S * E)", space: "O(S * E)" },
    defaultInput: { program: DEFAULT_PROGRAM },
    visualType: "grid",
    run,
    pseudocode: [
        "read the higher-order program",
        "collect every lambda into a constructor",
        "give each lambda a tag and keep its captured environment",
        "rewrite each application as apply(tag, argument)",
        "apply dispatches on the tag",
        "bind the argument to the constructor's parameter",
        "evaluate the constructor's body in the captured environment",
        "return the value and compare it with the closure evaluator",
    ],
    education: {
        intuition:
            "A closure is two things glued together: which code to run and what the free variables meant when it was created. Defunctionalization makes that pair explicit as data. The tag plays the role of the code pointer and the environment plays the role of the captured values. One dispatcher, usually a match over tags, replaces every call site that used to invoke a function value.",
        invariants: [
            "Every value is either an integer or a tagged constructor applied to an environment.",
            "Every tag refers to a lambda that exists in the program.",
            "The dispatcher is total over the tags that can appear.",
            "A closure's environment is copied when it is created, never mutated in place.",
        ],
        correctness:
            "Show that each step of the defunctionalized evaluator corresponds to a step of the closure evaluator with the same environment. A lambda evaluates to a closure whose tag identifies that lambda and whose environment is the current one; the higher-order evaluator stores exactly that pair. At an application the defunctionalized dispatcher finds the constructor by tag, binds its parameter in the captured environment, and evaluates its body, which is precisely the beta step the closure evaluator performs. By induction on the evaluation the two machines return the same value whenever both terminate.",
        complexityRationale:
            "Each evaluation step copies an environment of up to E bindings and performs a linear scan over the constructors, so a run of S steps costs O(S * E) time and space. In a real compiler the dispatcher is a jump table, which removes the scan.",
        uses: [
            "Compiling higher-order languages into first-order intermediate representations",
            "Enabling flow analysis and abstract interpretation on closures",
            "Explaining the design of abstract machines such as the SECD machine",
        ],
        references: [
            "Reynolds, J. C., 'Definitional Interpreters for Higher-Order Programming Languages', ACM Annual Conference, 1972",
            "Danvy, O. and Nielsen, L. R., 'Defunctionalization at Work', PPDP 2001",
            "Landin, P. J., 'The Mechanical Evaluation of Expressions', The Computer Journal, 1964",
        ],
        workedExample:
            "For ((lambda x. (lambda y. x) 2) 3), the lambdas become lam0(x) and lam1(y). The outer apply binds x = 3 and evaluates the body, which applies lam1 to 2, binds y = 2, and returns x = 3. The closure evaluator returns 3 as well.",
    },
};

export default module;
