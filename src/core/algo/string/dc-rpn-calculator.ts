/**
 * dc-rpn-calculator.ts - dc Reverse Polish Calculator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * dc is the classic Unix desk calculator and a tiny stack language. Its
 * program is a stream of tokens in reverse Polish order: a number is pushed on
 * the stack, and an operator pops its operands and pushes the result. This
 * module runs the arithmetic core: +, -, *, /, and %, plus the stack commands
 * d (duplicate), r (swap), c (clear), and p (print). Negative numbers use the
 * dc convention of a leading underscore, so "_3" is minus three and "-" is
 * subtraction. The run stops on an error, at the end of the program, or when
 * the step budget is exhausted.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(tokens) for a program of T tokens
 *   Space: O(stack) for the operand stack and the printed output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the operand stack, bottom first; the top value is YELLOW.
 *   - Row 1 holds the values already printed, in order.
 *   - meta carries the instruction pointer, the current token, the stack, the
 *     output, and any error message.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: each token has exactly one effect on the stack.
 *   - Terminates: every token consumes one step and the budget is clamped.
 *   - Errors are reported in a frame instead of throwing.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface DcInput {
    program?: string;
    maxSteps?: number;
}

const DEFAULT_PROGRAM = "5 3 - d * p 2 / p";
const OPERATORS = "+-*/%";

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

/** Split a dc program into numbers (with the underscore sign) and command characters. */
function tokenize(program: string): string[] {
    const re = /_?\d+|[+\-*/%]|[dpcr]/g;
    const tokens: string[] = [];
    let match: RegExpExecArray | null;
    while ((match = re.exec(program)) !== null) tokens.push(match[0]);
    return tokens;
}

function isNumber(token: string): boolean {
    return /^_?\d+$/.test(token);
}

function toNumber(token: string): number {
    return token.startsWith("_") ? -Number(token.slice(1)) : Number(token);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DcInput | null) ?? {};
    const program =
        typeof task.program === "string" && task.program.trim().length > 0
            ? task.program
            : DEFAULT_PROGRAM;
    const maxSteps = clampInt(task.maxSteps, 100, 1, 200);
    const tokens = tokenize(program);
    const stack: number[] = [];
    const output: number[] = [];

    let ip = 0;
    let steps = 0;
    let error = "";
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        stack.forEach((value, index) => {
            entities.push({
                id: `stack-${index}`,
                type: "cell",
                label: String(value),
                value,
                state: index === stack.length - 1 ? "active" : "visited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, role: "stack" },
            });
        });
        output.forEach((value, index) => {
            entities.push({
                id: `out-${index}`,
                type: "cell",
                label: String(value),
                value,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, role: "output" },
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
                ip,
                token: tokens[ip] ?? "",
                steps,
                stack: [...stack],
                output: [...output],
                error,
                ...extra,
            },
        };
    };

    yield frame(0, `Load the program "${program}" and start with an empty stack.`);

    while (ip < tokens.length && steps < maxSteps && error === "") {
        const token = tokens[ip] as string;
        yield frame(1, `Read token '${token}' at position ${ip}.`, { token });

        if (isNumber(token)) {
            const value = toNumber(token);
            stack.push(value);
            ip += 1;
            steps += 1;
            yield frame(2, `Push ${value}; the stack now holds ${stack.length} value(s).`);
        } else if (OPERATORS.includes(token)) {
            if (stack.length < 2) {
                error = `'${token}' needs two operands but the stack has ${stack.length}`;
                yield frame(3, `Stack underflow: ${error}.`, { error });
                break;
            }
            const b = stack.pop() as number;
            const a = stack.pop() as number;
            let result: number;
            if (token === "+") result = a + b;
            else if (token === "-") result = a - b;
            else if (token === "*") result = a * b;
            else if (token === "/") {
                if (b === 0) {
                    error = "division by zero";
                    yield frame(3, `Cannot divide ${a} by zero.`, { error });
                    break;
                }
                result = Math.trunc(a / b);
            } else {
                if (b === 0) {
                    error = "modulo by zero";
                    yield frame(3, `Cannot take ${a} modulo zero.`, { error });
                    break;
                }
                result = a % b;
            }
            if (!Number.isFinite(result) || Math.abs(result) > 1e12) {
                error = "result overflow";
                yield frame(3, `The result of ${a} ${token} ${b} is out of range.`, { error });
                break;
            }
            stack.push(result);
            ip += 1;
            steps += 1;
            yield frame(3, `Pop ${b} then ${a}; push ${a} ${token} ${b} = ${result}.`);
        } else if (token === "d" || token === "r") {
            if (token === "d") {
                if (stack.length < 1) {
                    error = "'d' needs at least one value";
                    yield frame(4, `Cannot duplicate: ${error}.`, { error });
                    break;
                }
                const top = stack[stack.length - 1] as number;
                stack.push(top);
                yield frame(4, `Duplicate the top value ${top}.`);
            } else {
                if (stack.length < 2) {
                    error = "'r' needs two values";
                    yield frame(4, `Cannot swap: ${error}.`, { error });
                    break;
                }
                const top = stack.length - 1;
                const below = top - 1;
                const tmp = stack[top] as number;
                stack[top] = stack[below] as number;
                stack[below] = tmp;
                yield frame(4, `Swap the top two values to ${stack[top]} and ${stack[below]}.`);
            }
            ip += 1;
            steps += 1;
        } else {
            if (token === "c") {
                stack.length = 0;
                yield frame(5, "Clear the stack.");
            } else {
                if (stack.length < 1) {
                    error = "'p' needs a value to print";
                    yield frame(5, `Cannot print: ${error}.`, { error });
                    break;
                }
                const top = stack[stack.length - 1] as number;
                output.push(top);
                yield frame(5, `Print the top value ${top} without popping it.`);
            }
            ip += 1;
            steps += 1;
        }
    }

    if (error !== "") {
        yield frame(6, `Stop because of the error: ${error}.`, { error });
    } else if (steps >= maxSteps) {
        yield frame(6, `Stop because the step budget of ${maxSteps} is exhausted.`);
    } else {
        yield frame(6, `Stop because the program is exhausted after ${steps} step(s).`);
    }
    yield frame(7, `Done: output [${output.join(", ")}] and stack [${stack.join(", ")}].`);
}

const module: AlgorithmModule = {
    id: "dc-rpn-calculator",
    name: "dc RPN Calculator",
    category: "string",
    complexity: { time: "O(tokens)", space: "O(stack)" },
    defaultInput: { program: DEFAULT_PROGRAM, maxSteps: 100 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: empty stack, empty output, instruction pointer at 0",
        "read the next token from the program",
        "if it is a number, push it onto the stack",
        "if it is an operator, pop b then a and push a op b",
        "if it is d, duplicate the top; if r, swap the top two values",
        "if it is c, clear the stack; if p, print the top value",
        "stop when the program ends, the step budget runs out, or an error occurs",
        "done: report the final stack and the printed output",
    ],
    education: {
        intuition:
            "Reverse Polish notation removes the need for parentheses by writing the operator after its two operands. A stack is the natural machine for that order: every number is pushed, and every operator consumes the two values on top and leaves one result. The whole calculator is therefore a single loop over the program plus a stack, which is exactly the shape of the stack machines used inside many language runtimes.",
        invariants: [
            "The stack always holds the values computed so far, with the most recent result on top.",
            "After each token, the stack is exactly what the prefix of the program evaluated to in RPN order.",
            "Every operator removes exactly two values and pushes exactly one, so its net effect is -1.",
            "Printed values leave the stack unchanged because p reads the top without popping.",
        ],
        correctness:
            "By induction on the number of tokens: a number token pushes exactly its value. An operator token pops b then a, which by the induction hypothesis are the values of the two immediately preceding subexpressions, and pushes a op b, the value of the combined expression. Stack commands only rearrange values without changing their meaning. When the program ends, the stack holds the value of the whole expression, and the output holds every value requested by p.",
        complexityRationale:
            "Each token is read once and does a constant amount of work, so the time is linear in the number of tokens. The stack can grow by at most one per token and the output by at most one per print, so the space is linear in the program length.",
        uses: [
            "Stack-based calculators such as dc, bc, and HP reverse Polish calculators",
            "Teaching stack machines, the execution model behind many bytecode interpreters",
            "Evaluating expressions without a parser or parentheses",
            "A tiny testbed for interpreter loops and error handling",
        ],
        references: [
            "dc(1), the Unix desk calculator manual page",
            "B. Kernighan and R. Pike, The Unix Programming Environment, Prentice Hall, 1984",
            "A. Aho, M. Lam, R. Sethi, and J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 2",
        ],
        workedExample:
            "For '5 3 - d * p 2 / p': push 5 and 3, then '-' pops 3 and 5 and pushes 2. 'd' duplicates 2, so the stack is 2 2, and '*' replaces it with 4. 'p' prints 4, '2' pushes 2, '/' computes 4 / 2 = 2, and the last 'p' prints 2.",
    },
};

export default module;
