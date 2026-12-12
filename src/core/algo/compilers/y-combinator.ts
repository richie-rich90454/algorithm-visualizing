/**
 * y-combinator.ts - The Y Combinator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Y combinator is a fixed-point operator: for any function F it returns a
 * value Y F such that Y F = F (Y F). That equation is exactly what a recursive
 * function needs. Instead of referring to itself by name, an anonymous
 * factorial receives a "self" argument and calls self(n - 1); Y rebuilds self
 * from F each time, so the recursion never mentions its own name. This module
 * evaluates factorial with a real Y combinator and records every unfold, call,
 * and return.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) calls for fact(n)
 *   Space: O(n) for the call stack and the recorded trace
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per active call on the stack, plus a result bar.
 *   - The deepest call is YELLOW (active), outer calls are VISITED.
 *   - The result bar turns GREEN (sorted) once a value is returned.
 *   - meta carries the depth, call count, stack, and last returned value.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: no randomness, plain function application.
 *   - Terminates for every finite n because each recursive call lowers n.
 *   - Uses only anonymous functions and closures, no named recursion.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Fact = (n: number) => number;

/** The strict Y combinator: Y f = f (Y f), for a function f on functions. */
function Y(f: (self: Fact) => Fact): Fact {
    const x = (g: (h: unknown) => Fact): Fact => f((n: number) => g(g)(n));
    return x(x as unknown as (h: unknown) => Fact);
}

interface Event {
    kind: "call" | "return";
    n: number;
    depth: number;
    result?: number;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = clampInt(task.n, 5, 0, 10);

    const events: Event[] = [];
    let depth = 0;
    let calls = 0;
    const fact = Y((self) => (value: number) => {
        depth += 1;
        calls += 1;
        events.push({ kind: "call", n: value, depth });
        const result = value <= 1 ? 1 : value * self(value - 1);
        events.push({ kind: "return", n: value, depth, result });
        depth -= 1;
        return result;
    });
    const value = fact(n);

    const stack: number[] = [];
    let lastResult = 0;
    let step = 0;

    const entities = (): VisualEntity[] => {
        const bars: VisualEntity[] = stack.map((stackN, index) => {
            const state: EntityState = index === stack.length - 1 ? "active" : "visited";
            return {
                id: `stack-${index}`,
                type: "bar",
                label: `fact(${stackN})`,
                value: stackN,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { depth: index + 1, kind: "stack" },
            };
        });
        bars.push({
            id: "result",
            type: "bar",
            label: `result ${lastResult}`,
            value: lastResult,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "result" },
        });
        return bars;
    };

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            n,
            calls,
            depth: stack.length,
            stack: [...stack],
            lastResult,
            value,
            ...extra,
        },
    });

    yield frame(0, "Define Y = lambda f. (lambda x. f (x x)) (lambda x. f (x x)).");
    yield frame(
        1,
        "Take an anonymous factorial F that receives a self reference instead of its own name.",
    );
    yield frame(2, `Evaluate fact = Y F and call fact(${n}); Y guarantees fact = F fact.`);

    for (const event of events) {
        if (event.kind === "call") {
            stack.push(event.n);
            yield frame(
                3,
                `Unfold Y F again for the call self(${event.n}): self is a fresh copy of fact.`,
                {
                    event: "call",
                    callN: event.n,
                    depth: event.depth,
                },
            );
            if (event.n <= 1) {
                yield frame(
                    4,
                    `fact(${event.n}) hits the base case: return 1 without unfolding further.`,
                    {
                        event: "base",
                        callN: event.n,
                    },
                );
            }
        } else {
            stack.pop();
            lastResult = event.result ?? 0;
            if (event.n <= 1) {
                yield frame(
                    4,
                    `fact(${event.n}) returns 1; the stack shrinks to depth ${stack.length}.`,
                    {
                        event: "return",
                        callN: event.n,
                        result: lastResult,
                    },
                );
            } else {
                yield frame(
                    5,
                    `fact(${event.n}) = ${event.n} times ${event.n - 1}! = ${lastResult}; the stack shrinks to depth ${stack.length}.`,
                    {
                        event: "return",
                        callN: event.n,
                        result: lastResult,
                    },
                );
            }
        }
    }

    yield frame(
        6,
        `Done: Y F applied to ${n} is ${value}, using ${calls} call(s) and no named recursion.`,
        {
            done: true,
            factorial: value,
        },
    );
}

const module: AlgorithmModule = {
    id: "y-combinator",
    name: "Y Combinator",
    category: "compilers",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 5 },
    visualType: "array",
    run,
    pseudocode: [
        "define Y = lambda f. (lambda x. f (x x)) (lambda x. f (x x))",
        "take an anonymous factorial F that receives a self reference",
        "evaluate fact = Y F, so that fact = F fact",
        "to call self(n-1), unfold Y F again: self is a fresh copy of fact",
        "if n <= 1, return 1 without unfolding further",
        "otherwise return n times self(n-1)",
        "done: report the factorial value and the number of unfoldings",
    ],
    education: {
        intuition:
            "A recursive function normally calls itself by name, but in the pure lambda calculus there are no names. The Y combinator manufactures self-reference: it duplicates a function that expects a copy of itself, feeding that copy into the recursion. Every recursive call re-runs the duplication, which is why Y F and F (Y F) are interchangeable.",
        invariants: [
            "Y F is equal to F (Y F) at every unfold.",
            "Each call on the stack has a strictly smaller n than the call below it.",
            "The stack depth equals the number of active (not yet returned) calls.",
            "The final result is the product n * (n-1) * ... * 1.",
        ],
        correctness:
            "Y is the fixed-point combinator: for any F, Y F = F (Y F), because (x x) with x = lambda x. f (x x) beta-reduces to f (x x) and then to f (Y F). The factorial function F is defined so that F self n = 1 when n <= 1 and n * self(n-1) otherwise. Substituting self = Y F and using the fixed-point equation, fact n satisfies fact n = 1 for n <= 1 and fact n = n * fact(n-1), the exact definition of n!. Induction on n gives the closed form n! for every n >= 0.",
        complexityRationale:
            "Each call makes exactly one recursive call with n - 1, so there are n + 1 calls for fact(n) if we count from n down to 0, and the recorded events are linear in n. The call stack holds at most n + 1 frames, and the trace stores a constant number of fields per event, so both time and space are O(n).",
        uses: [
            "Implementing recursion in the untyped lambda calculus",
            "Explaining fixed points in programming-language theory",
            "A compact demonstration of closures and higher-order functions",
        ],
        references: [
            "Curry and Feys, Combinatory Logic, Volume I, 1958",
            "Barendregt, The Lambda Calculus: Its Syntax and Semantics, 1984",
            "Pierce, Types and Programming Languages, Chapter 5 (untyped lambda calculus)",
        ],
        workedExample:
            "For n = 3: fact(3) unfolds to F fact 3, which needs fact(2); that unfolds to F fact 2, which needs fact(1); fact(1) hits the base case and returns 1; then 2 * 1 = 2 returns; then 3 * 2 = 6 returns. Each 'fact' in the trace is rebuilt from Y F, never looked up by name.",
    },
};

export default module;
