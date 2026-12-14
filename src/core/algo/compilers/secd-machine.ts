/**
 * secd-machine.ts - SECD Abstract Machine
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The SECD machine, described by Peter Landin in 1964, is a small abstract
 * machine that evaluates the lambda calculus. Its state has four parts:
 * the Stack of values, the Environment of variable bindings, the Control list
 * of expressions still to evaluate, and the Dump of saved states. Evaluating an
 * application saves the current state on the dump, evaluates the function and
 * the argument, then applies the resulting closure by entering its body with
 * the argument bound. When control is empty the top of the stack is the result;
 * if the dump is not empty, the machine restores the saved state first.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) machine transitions
 *   Space: O(steps) for the stack, environment, control, and dump
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the value stack, with the top value YELLOW.
 *   - Row 1 is the environment, one cell per binding `x=value`.
 *   - Row 2 is the control list, the next expression YELLOW.
 *   - Row 3 is the dump, one cell per saved state.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the four components decide the next transition.
 *   - Terminates: a step budget caps non-terminating terms.
 *   - Closures capture their environment, so variable lookup is lexical.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Term =
    | { kind: "num"; value: number }
    | { kind: "var"; name: string }
    | { kind: "lam"; param: string; body: Term }
    | { kind: "app"; fn: Term; arg: Term };

type Value =
    | { kind: "num"; value: number }
    | { kind: "closure"; param: string; body: Term; env: Binding[] };

interface Binding {
    name: string;
    value: Value;
}

type ControlItem = Term | { kind: "ap" };

interface DumpFrame {
    stack: Value[];
    env: Binding[];
    control: ControlItem[];
}

interface SecdInput {
    expression?: string;
    maxSteps?: number;
}

const DEFAULT_EXPRESSION = "((\\x.\\y.x) 1) 2";

function pretty(term: Term): string {
    switch (term.kind) {
        case "num":
            return String(term.value);
        case "var":
            return term.name;
        case "lam":
            return `(\\${term.param}. ${pretty(term.body)})`;
        case "app":
            return `(${pretty(term.fn)} ${pretty(term.arg)})`;
    }
}

function prettyValue(value: Value): string {
    return value.kind === "num"
        ? String(value.value)
        : `<closure ${value.param}. ${pretty(value.body)}>`;
}

function parse(text: string): Term {
    let i = 0;
    const skip = (): void => {
        while (i < text.length && /\s/.test(text[i] as string)) i += 1;
    };
    const parseExpr = (): Term => {
        skip();
        if (text[i] === "\\" || text[i] === "λ") {
            i += 1;
            skip();
            let name = "";
            while (i < text.length && /[A-Za-z0-9_]/.test(text[i] as string)) name += text[i++];
            skip();
            if (text[i] === ".") i += 1;
            return { kind: "lam", param: name || "x", body: parseExpr() };
        }
        return parseApp();
    };
    const parseAtom = (): Term => {
        skip();
        const c = text[i];
        if (c === "(") {
            i += 1;
            const inner = parseExpr();
            skip();
            if (text[i] === ")") i += 1;
            return inner;
        }
        if (c !== undefined && /\d/.test(c)) {
            let digits = "";
            while (i < text.length && /\d/.test(text[i] as string)) digits += text[i++];
            return { kind: "num", value: Number(digits) };
        }
        let name = "";
        while (i < text.length && /[A-Za-z0-9_]/.test(text[i] as string)) name += text[i++];
        return { kind: "var", name: name || "?" };
    };
    const parseApp = (): Term => {
        let result = parseAtom();
        while (true) {
            skip();
            const c = text[i];
            if (c === undefined || c === ")" || c === ".") break;
            if (c === "\\" || c === "λ") break;
            result = { kind: "app", fn: result, arg: parseAtom() };
        }
        return result;
    };
    return parseExpr();
}

function lookup(env: Binding[], name: string): Value | undefined {
    for (let i = env.length - 1; i >= 0; i -= 1) {
        if ((env[i] as Binding).name === name) return (env[i] as Binding).value;
    }
    return undefined;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SecdInput | null) ?? {};
    const source =
        typeof task.expression === "string" && task.expression.trim().length > 0
            ? task.expression
            : DEFAULT_EXPRESSION;
    const maxSteps =
        typeof task.maxSteps === "number" && Number.isFinite(task.maxSteps)
            ? Math.max(1, Math.min(400, Math.trunc(task.maxSteps)))
            : 200;

    const term = parse(source);
    let stack: Value[] = [];
    let env: Binding[] = [];
    let control: ControlItem[] = [term];
    let dump: DumpFrame[] = [];
    let steps = 0;
    let halted = false;
    let result = "";
    let error = "";
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        stack.slice(-12).forEach((value, index) => {
            const position = stack.length - Math.min(12, stack.length) + index;
            entities.push({
                id: `stack-${position}`,
                type: "cell",
                label: prettyValue(value),
                value: value.kind === "num" ? value.value : prettyValue(value),
                state: position === stack.length - 1 ? "active" : "visited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: position, role: "stack", kind: value.kind },
            });
        });
        if (env.length === 0) {
            entities.push({
                id: "env-empty",
                type: "cell",
                label: "(empty)",
                value: "",
                state: "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: 0, role: "env" },
            });
        } else {
            env.slice(-12).forEach((binding, index) => {
                entities.push({
                    id: `env-${index}`,
                    type: "cell",
                    label: `${binding.name}=${prettyValue(binding.value)}`,
                    value: binding.name,
                    state: "visited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 1, col: index, role: "env", name: binding.name },
                });
            });
        }
        control.slice(0, 12).forEach((item, index) => {
            entities.push({
                id: `ctrl-${index}`,
                type: "cell",
                label: item.kind === "ap" ? "ap" : pretty(item),
                value: item.kind === "ap" ? "ap" : pretty(item),
                state: index === 0 ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: index, role: "control", kind: item.kind },
            });
        });
        dump.slice(0, 12).forEach((_, index) => {
            entities.push({
                id: `dump-${index}`,
                type: "cell",
                label: `dump ${index}`,
                value: index,
                state: "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 3, col: index, role: "dump" },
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
                steps,
                halted,
                result,
                error,
                stackSize: stack.length,
                controlSize: control.length,
                dumpDepth: dump.length,
                environment: env.map((binding) => `${binding.name}=${prettyValue(binding.value)}`),
                ...extra,
            },
        };
    };

    yield frame(0, `Parse "${source}" and start with an empty stack, environment, and dump.`, {
        expression: source,
    });

    while (steps < maxSteps && !halted && error === "") {
        if (control.length === 0) {
            if (dump.length === 0) {
                halted = true;
                const value = stack[stack.length - 1];
                result = value ? prettyValue(value) : "no value";
                yield frame(1, `Control and dump are empty: halt with result ${result}.`);
                break;
            }
            const saved = dump.pop() as DumpFrame;
            const value = stack[stack.length - 1] as Value;
            stack = [...saved.stack, value];
            env = saved.env;
            control = saved.control;
            steps += 1;
            yield frame(
                2,
                `Control is empty: restore the saved state from the dump and push ${prettyValue(value)}.`,
            );
            continue;
        }

        const item = control.shift() as ControlItem;
        if (item.kind === "num") {
            stack.push({ kind: "num", value: item.value });
            steps += 1;
            yield frame(3, `Literal: push ${item.value} onto the stack.`);
        } else if (item.kind === "var") {
            const value = lookup(env, item.name);
            if (!value) {
                error = `unbound variable ${item.name}`;
                yield frame(4, `Lookup fails: ${error}.`);
                break;
            }
            stack.push(value);
            steps += 1;
            yield frame(
                4,
                `Variable: look up ${item.name} in the environment and push ${prettyValue(value)}.`,
            );
        } else if (item.kind === "lam") {
            const closure: Value = {
                kind: "closure",
                param: item.param,
                body: item.body,
                env: [...env],
            };
            stack.push(closure);
            steps += 1;
            yield frame(5, `Lambda: push the closure for \\${item.param}. ${pretty(item.body)}.`);
        } else if (item.kind === "app") {
            dump.push({ stack: [...stack], env: [...env], control: [...control] });
            control = [item.fn, item.arg, { kind: "ap" }];
            stack = [];
            steps += 1;
            yield frame(
                6,
                `Application: save the state on the dump and evaluate ${pretty(item.fn)} then ${pretty(item.arg)}.`,
            );
        } else {
            const arg = stack.pop() as Value | undefined;
            const fn = stack.pop() as Value | undefined;
            if (!arg || !fn || fn.kind !== "closure") {
                error = "attempt to apply a non-function";
                yield frame(7, `Apply fails: ${error}.`);
                break;
            }
            dump.push({ stack: [...stack], env: [...env], control: [...control] });
            env = [...fn.env, { name: fn.param, value: arg }];
            control = [fn.body];
            stack = [];
            steps += 1;
            yield frame(
                7,
                `Apply: bind ${fn.param} to ${prettyValue(arg)} and enter the closure body.`,
            );
        }
    }

    if (!halted) {
        if (error === "") {
            error = `step budget of ${maxSteps} exhausted`;
            result = stack.length > 0 ? prettyValue(stack[stack.length - 1] as Value) : "no value";
            yield frame(8, `Stop: the step budget is exhausted with ${result} on top.`);
        } else {
            yield frame(8, `Done with an error: ${error}.`);
        }
    }
    yield frame(8, `Done: result ${result || "(none)"} after ${steps} transition(s).`);
}

const module: AlgorithmModule = {
    id: "secd-machine",
    name: "SECD Machine",
    category: "compilers",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { expression: DEFAULT_EXPRESSION, maxSteps: 200 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: stack, environment, and dump empty; control holds the expression",
        "if control is empty and the dump is empty, halt with the top of the stack",
        "if control is empty, restore the stack, environment, and control from the dump",
        "if the next control item is a number, push its value",
        "if it is a variable, push its binding from the environment",
        "if it is a lambda, push the closure of the lambda and the current environment",
        "if it is an application, save the state and evaluate the function then the argument",
        "at an ap marker, bind the argument and enter the closure body",
        "done: report the final value and the number of transitions",
    ],
    education: {
        intuition:
            "A lambda term is not a program for a real machine, so Landin made the machine explicit. The control list is what remains to be evaluated, the stack holds intermediate values, the environment remembers what variables mean, and the dump stores the context that must be restored after a nested evaluation finishes. Application is the only interesting case: evaluate the function, evaluate the argument, and then apply. A closure carries its defining environment so that the same lambda can be applied many times without confusing variables.",
        invariants: [
            "The environment binds each variable to the value from the nearest enclosing lambda.",
            "The dump holds exactly the states suspended by applications that are still in progress.",
            "When control becomes empty, the top of the stack is the value of the expression just evaluated.",
            "Every transition consumes one control item or restores one dump frame, so the step count is a measure of work.",
        ],
        correctness:
            "The transition rules mirror the call-by-value operational semantics of the lambda calculus. Evaluating the function before the argument, saving the surrounding state, and applying a closure to a value are exactly the rules for application, while the literal, variable, and lambda rules push the corresponding values. By induction on the number of transitions, the machine state always represents the same computation as the original term, and when the dump is empty and the stack holds one value that value is the term's call-by-value result.",
        complexityRationale:
            "Each transition does a constant amount of list work, so the time is proportional to the number of transitions. The stack, control, environment, and dump together hold at most a constant amount of data per transition, which gives the same bound for space.",
        uses: [
            "Teaching operational semantics and abstract machines",
            "The basis of lazy and strict functional-language implementations",
            "Compiling functional languages to a small virtual machine",
            "Exploring call-by-value versus call-by-name evaluation strategies",
        ],
        references: [
            "P. Landin, The Mechanical Evaluation of Expressions, The Computer Journal, 1964",
            "G. Plotkin, Call-by-Name, Call-by-Value and the Lambda Calculus, Theoretical Computer Science, 1975",
            "S. Diehl, P. Hartel, and P. Sestoft, Abstract Machines for Programming Language Implementation, 2000",
        ],
        workedExample:
            "For ((\\x.\\y.x) 1) 2, the outer application saves the state and evaluates (\\x.\\y.x) 1. That inner application binds x to 1 and returns the closure \\y.x. The saved state pushes the closure, then evaluates 2, and applying the closure binds y to 2 and returns x, which is 1.",
    },
};

export default module;
