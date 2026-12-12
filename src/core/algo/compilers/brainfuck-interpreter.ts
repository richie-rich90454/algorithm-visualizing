/**
 * brainfuck-interpreter.ts - Brainfuck Interpreter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Brainfuck is an eight-command esoteric language on a tape of byte cells with
 * a movable pointer. This module executes the core commands: ">" and "<" move
 * the pointer, "+" and "-" change the current cell modulo 256, and "[" / "]"
 * form a while loop that runs while the current cell is nonzero. Any other
 * character is a comment. Matching brackets are precomputed with a stack, so
 * each jump is O(1). A step budget bounds the run even for programs that never
 * halt.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) executed commands plus O(program) bracket matching
 *   Space: O(cells + program) for the tape and the bracket table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per tape slot; the pointer cell is YELLOW (active).
 *   - Nonzero cells are VISITED, zero cells IDLE.
 *   - meta carries the instruction pointer, the pointer, the tape, and steps.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the tape, pointer, and instruction pointer decide the next step.
 *   - Terminates: the step budget caps non-halting programs.
 *   - The pointer is clamped to the tape, so no access ever goes out of bounds.
 *   - An unmatched bracket is treated as a no-op.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BrainfuckInput {
    program?: string;
    maxSteps?: number;
    cells?: number;
}

const DEFAULT_PROGRAM = "++[>++<-]>#";

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function matchBrackets(program: string): Map<number, number> {
    const match = new Map<number, number>();
    const stack: number[] = [];
    for (let i = 0; i < program.length; i += 1) {
        const char = program[i];
        if (char === "[") {
            stack.push(i);
        } else if (char === "]") {
            const open = stack.pop();
            if (open !== undefined) {
                match.set(open, i);
                match.set(i, open);
            }
        }
    }
    return match;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BrainfuckInput | null) ?? {};
    const program =
        typeof task.program === "string" && task.program.length > 0
            ? task.program
            : DEFAULT_PROGRAM;
    const maxSteps = clampInt(task.maxSteps, 200, 1, 400);
    const cellCount = clampInt(task.cells, 16, 4, 32);
    const match = matchBrackets(program);
    const tape = new Array<number>(cellCount).fill(0);

    let pointer = 0;
    let ip = 0;
    let steps = 0;
    let frameStep = 0;

    const frame = (line: number, description: string, op: string): VisualFrame => {
        const entities: VisualEntity[] = tape.map((value, index) => {
            let state: EntityState = value === 0 ? "idle" : "visited";
            if (index === pointer) state = "active";
            return {
                id: `cell-${index}`,
                type: "cell",
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, pointer: index === pointer },
            };
        });
        return {
            stepNumber: frameStep++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                ip,
                pointer,
                steps,
                op,
                tape: [...tape],
            },
        };
    };

    yield frame(
        0,
        `Load the program (${program.length} characters) and zero ${cellCount} tape cells.`,
        "",
    );

    while (ip < program.length && steps < maxSteps) {
        const op = program[ip] as string;
        if (op === ">") {
            pointer = Math.min(pointer + 1, cellCount - 1);
            ip += 1;
            steps += 1;
            yield frame(
                1,
                `'>': move the pointer right to cell ${pointer} (clamped to the tape).`,
                op,
            );
        } else if (op === "<") {
            pointer = Math.max(pointer - 1, 0);
            ip += 1;
            steps += 1;
            yield frame(
                1,
                `'<': move the pointer left to cell ${pointer} (clamped to the tape).`,
                op,
            );
        } else if (op === "+") {
            tape[pointer] = ((tape[pointer] as number) + 1) % 256;
            ip += 1;
            steps += 1;
            yield frame(2, `'+': cell ${pointer} becomes ${tape[pointer]}.`, op);
        } else if (op === "-") {
            tape[pointer] = ((tape[pointer] as number) + 255) % 256;
            ip += 1;
            steps += 1;
            yield frame(2, `'-': cell ${pointer} becomes ${tape[pointer]}.`, op);
        } else if (op === "[") {
            const cell = tape[pointer] as number;
            if (cell === 0) {
                const target = match.get(ip);
                ip = target === undefined ? ip + 1 : target + 1;
                steps += 1;
                yield frame(
                    3,
                    `'[': cell ${pointer} is zero, so jump past the matching ']' to ${ip}.`,
                    op,
                );
            } else {
                ip += 1;
                steps += 1;
                yield frame(3, `'[': cell ${pointer} is ${cell}, so enter the loop.`, op);
            }
        } else if (op === "]") {
            const cell = tape[pointer] as number;
            if (cell !== 0) {
                const target = match.get(ip);
                ip = target === undefined ? ip + 1 : target + 1;
                steps += 1;
                yield frame(4, `']': cell ${pointer} is ${cell}, so jump back to ${ip}.`, op);
            } else {
                ip += 1;
                steps += 1;
                yield frame(4, `']': cell ${pointer} is zero, so leave the loop.`, op);
            }
        } else {
            ip += 1;
            steps += 1;
            yield frame(5, `'${op}': not a command, treated as a comment and skipped.`, op);
        }
    }

    yield frame(
        6,
        ip >= program.length
            ? `Program ended after ${steps} step(s); the pointer rests at cell ${pointer}.`
            : `Step budget of ${maxSteps} exhausted at instruction ${ip}; the pointer rests at cell ${pointer}.`,
        "",
    );
    yield frame(7, `Done: tape [${tape.join(", ")}] with the pointer at cell ${pointer}.`, "");
}

const module: AlgorithmModule = {
    id: "brainfuck-interpreter",
    name: "Brainfuck Interpreter",
    category: "compilers",
    complexity: { time: "O(steps + program)", space: "O(cells + program)" },
    defaultInput: { program: DEFAULT_PROGRAM, maxSteps: 200, cells: 16 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: zeroed tape, pointer at cell 0, instruction pointer at 0",
        "'>' or '<': move the pointer one cell, clamped to the tape",
        "'+' or '-': add or subtract one from the current cell modulo 256",
        "'[': if the current cell is zero, jump just past the matching ']'",
        "']': if the current cell is nonzero, jump just past the matching '['",
        "otherwise treat the character as a comment and skip it",
        "advance the instruction pointer until the program ends or the budget runs out",
        "done: report the final tape, the pointer, and the steps executed",
    ],
    education: {
        intuition:
            "Brainfuck has one data structure, a tape of bytes, and one cursor. Loops are just 'while the current byte is nonzero'. Despite that, the language is Turing-complete, so this tiny interpreter is a complete (if slow) model of computation. Watching the tape and pointer after each command makes the loop mechanics concrete.",
        invariants: [
            "The pointer always names a valid tape cell because moves are clamped.",
            "A cell always holds an integer from 0 to 255.",
            "A '[' and its matching ']' jump to each other's neighbor, so the loop body is skipped exactly when the cell is zero.",
            "The instruction pointer advances by one except on a taken jump.",
        ],
        correctness:
            "Each command is executed exactly as the language defines: pointer moves, byte increments modulo 256, and while-loops over the current cell. Precomputing bracket matches with a stack gives the same target a linear scan would find, so the jump semantics are exact. By induction on the number of executed commands, the simulated tape and pointer equal the state of a real interpreter after the same commands; the step budget only truncates non-halting programs, which is reported honestly.",
        complexityRationale:
            "Bracket matching scans the program once with a stack, O(program) time and space. Each executed command does O(1) work, and at most the step budget of them run, so the time is O(steps + program). The tape has a fixed number of cells and the bracket table is linear in the program, giving the same space bound.",
        uses: [
            "Teaching interpreters, tape machines, and loop compilation",
            "A minimal target for compilers and code generators",
            "An approachable model of Turing completeness",
        ],
        references: [
            "Müller, Brainfuck language specification, 1993 (also the Esolang wiki entry)",
            "Böhm and Jacopini, Flow diagrams, Turing machines and languages with only two formation rules, Communications of the ACM, 1966",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, Chapter 2 (interpreters)",
        ],
        workedExample:
            "For '++[>++<-]>' the first two '+' set cell 0 to 2. The '[' sees 2 and enters: '>' moves right, '++' sets cell 1 to 2, '<' returns, '-' drops cell 0 to 1. The ']' sees 1 and jumps back. After a second pass cell 0 is 0, cell 1 is 4, and the final '>' leaves the pointer on cell 1.",
    },
};

export default module;
