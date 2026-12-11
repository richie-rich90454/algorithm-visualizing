/**
 * s-expression-parser.ts - Recursive S-expression parser with an explicit stack.
 *
 * An S-expression is either an atom or a parenthesized list of expressions.
 * The grammar is tiny:
 *
 *   expr  ::= atom | "(" expr* ")"
 *   atom  ::= any run of characters other than whitespace, "(" or ")"
 *
 * Instead of recursing, the parser keeps a stack of open lists. Reading "("
 * pushes a new list, reading ")" pops it and attaches it to its parent, and
 * any other run of characters becomes an atom in the current list.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n input characters
 *   Space: O(d) for the nesting depth d
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type Expr = string | Expr[];

function makeSource(text: string, index: number, state: EntityState): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const position = Number(char.metadata["index"]);
        if (position < index) return { ...char, state: "sorted" };
        if (position === index) return { ...char, state };
        return { ...char, state: "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "(+ 1 (* 2 3))";

    const top: Expr[] = [];
    const stack: Expr[][] = [];
    let current: Expr[] = top;
    let index = 0;
    let error: string | null = null;
    let step = 0;

    const result = (): Expr | Expr[] => (top.length === 1 ? (top[0] as Expr) : top);

    const frame = (
        description: string,
        codeLineNumber: number,
        state: EntityState = "comparing",
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeSource(text, index, state),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { index, depth: stack.length, ...extra },
    });

    yield frame("Start at the first character with an empty stack.", 0);
    step += 1;

    while (index < text.length && error === null) {
        const char = text[index] ?? "";

        if (/\s/.test(char)) {
            let skipped = 0;
            while (index < text.length && /\s/.test(text[index] ?? "")) {
                index += 1;
                skipped += 1;
            }
            yield frame(`Skip ${skipped} whitespace character(s).`, 1, "idle");
            step += 1;
            continue;
        }

        if (char === "(") {
            const list: Expr[] = [];
            current.push(list);
            stack.push(current);
            current = list;
            index += 1;
            yield frame("Open a new list and push the current one.", 2);
            step += 1;
            continue;
        }

        if (char === ")") {
            if (stack.length === 0) {
                error = "unexpected closing parenthesis";
                index += 1;
                yield frame('Unbalanced ")": there is no open list to close.', 3, "error", {
                    error,
                });
                step += 1;
                break;
            }
            current = stack.pop() as Expr[];
            index += 1;
            yield frame("Close the top list and attach it to its parent.", 3);
            step += 1;
            continue;
        }

        const start = index;
        while (index < text.length && !/[\s()]/.test(text[index] ?? "")) index += 1;
        const atom = text.slice(start, index);
        current.push(atom);
        yield frame(`Read the atom "${atom}".`, 4, "highlight", { atom });
        step += 1;
    }

    if (error === null && stack.length > 0) {
        error = "unclosed list";
        yield frame("The input ended with an open list.", 3, "error", { error });
        step += 1;
    }

    yield frame(
        error === null
            ? `Done: parsed ${top.length} top-level expression(s).`
            : `Done with an error: ${error}.`,
        5,
        error === null ? "sorted" : "error",
        { result: result() as unknown as VisualFrame["meta"][string], error },
    );
}

const module: AlgorithmModule = {
    id: "s-expression-parser",
    name: "S-Expression Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(d)" },
    defaultInput: { text: "(+ 1 (* 2 3))" },
    visualType: "text",
    run,
    pseudocode: [
        "start at the first character with an empty stack",
        "skip whitespace",
        'if the next character is "(", open a new list and push it',
        'if it is ")", close the top list and attach it to its parent',
        "otherwise read an atom up to the next space or parenthesis",
        "done: return the parsed expression",
    ],
    education: {
        intuition:
            "S-expressions are the simplest structured text: atoms and nested parentheses. A stack remembers which list is currently being filled, so the parser never needs recursion and the nesting depth is the only memory it uses.",
        invariants: [
            "The stack holds exactly the lists that have been opened but not yet closed.",
            "The current list is the innermost open list, or the top level when the stack is empty.",
            "Every consumed character is either whitespace, a parenthesis, or part of a completed atom.",
        ],
        correctness:
            'Each "(" pushes the enclosing list and starts a fresh one, and each ")" restores the enclosing list after the inner one is complete, exactly matching the grammar. Atoms consume maximal runs of non-delimiter characters. When the input is exhausted with an empty stack, the top-level list contains precisely the parsed expressions.',
        complexityRationale:
            "Every character is examined a constant number of times, so parsing is linear. The stack grows with the nesting depth and the result holds one node per atom or list.",
        uses: [
            "Reading configuration and data files in Lisp-like formats",
            "Representing abstract syntax trees for interpreters",
            "Parsing command-line expressions in tools such as Emacs and Clojure",
        ],
        references: [
            "McCarthy, Recursive Functions of Symbolic Expressions and Their Computation by Machine, 1960",
            "Abelson and Sussman, Structure and Interpretation of Computer Programs, 1996",
        ],
        workedExample:
            'For "(+ 1 (* 2 3))" the parser opens a list, reads the atom "+", reads "1", opens an inner list, reads "*", "2" and "3", closes the inner list, then closes the outer one. The result is ["+", "1", ["*", "2", "3"]].',
    },
};

export default module;
