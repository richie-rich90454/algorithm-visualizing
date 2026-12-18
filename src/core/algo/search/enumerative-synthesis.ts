/**
 * enumerative-synthesis.ts – Enumerative Program Synthesis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Searches a space of small arithmetic expressions for one that matches a set
 * of input-output examples. Expressions are enumerated bottom-up by size,
 * combining already-kept programs of smaller sizes with binary operators.
 * Two expressions that produce the same outputs on every example are
 * observationally equivalent, so only the first is kept: the rest cannot lead
 * to a different solution and are pruned, which keeps the pool small.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the size bound, with pruning by equivalence
 *   Space: O(pool · |examples|) for the kept expressions and their outputs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each example row shows its input, expected output, and candidate output.
 *   - A matching candidate output turns GREEN (sorted); a mismatch turns RED.
 *   - The candidate column is YELLOW while it is being evaluated.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Deterministic: the enumeration order is fixed.
 *   - Complete up to the size bound for the given grammar.
 *   - Observational equivalence pruning never removes the only solution.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Example {
    x: number;
    y: number;
}

interface Expr {
    text: string;
    size: number;
    outputs: number[];
}

interface SynthesisTask {
    examples: Example[];
    maxSize: number;
}

const OPERATORS = ["+", "*"] as const;

function applyOperator(op: string, a: number, b: number): number {
    return op === "+" ? a + b : a * b;
}

function makeCells(
    examples: Example[],
    outputs: number[] | null,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    ["x", "want", "got"].forEach((label, col) => {
        cells.push({
            id: `head-${col}`,
            type: "cell" as const,
            label,
            value: label,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col },
        });
    });
    examples.forEach((example, row) => {
        const values: Array<number | string> = [
            example.x,
            example.y,
            outputs === null ? "–" : (outputs[row] ?? 0),
        ];
        values.forEach((value, col) => {
            cells.push({
                id: `row-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row}-${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: row + 1, col },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<SynthesisTask> | null) ?? {};
    const examples: Example[] =
        Array.isArray(task.examples) && task.examples.length > 0
            ? task.examples.map((example) => ({ x: Number(example.x), y: Number(example.y) }))
            : [
                  { x: 0, y: 1 },
                  { x: 1, y: 3 },
                  { x: 2, y: 5 },
              ];
    const requested = typeof task.maxSize === "number" ? Math.floor(task.maxSize) : 7;
    const maxSize = Math.max(1, Math.min(9, requested));

    let step = 0;
    let tested = 0;
    let kept = 0;
    let solution: string | null = null;
    let candidateExpr = "";
    let candidateOutputs: number[] | null = null;

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[] | null> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(examples, candidateOutputs, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: examples.length + 1,
            cols: 3,
            tested,
            kept,
            size: 0,
            expression: candidateExpr,
            solution,
            outputs: candidateOutputs ?? [],
            ...extra,
        },
    });

    const bySize = new Map<number, Expr[]>();
    const seen = new Map<string, string>();

    const consider = function* (
        text: string,
        size: number,
        outputs: number[],
    ): Generator<VisualFrame, boolean, unknown> {
        tested += 1;
        candidateExpr = text;
        candidateOutputs = outputs;
        const matches = outputs.every((value, index) => value === examples[index]?.y);
        const states = new Map<string, EntityState>();
        examples.forEach((_example, row) => states.set(`${row}-2`, "comparing"));
        yield frame(states, `Evaluating ${text} at size ${size}.`, 3, { size });

        const key = outputs.join(",");
        if (matches) {
            solution = text;
            const solved = new Map<string, EntityState>();
            examples.forEach((_example, row) => solved.set(`${row}-2`, "sorted"));
            yield frame(solved, `${text} matches every example; returning it.`, 4, { size });
            return true;
        }
        if (seen.has(key)) {
            const duplicate = new Map<string, EntityState>();
            examples.forEach((_example, row) => duplicate.set(`${row}-2`, "highlight"));
            yield frame(
                duplicate,
                `${text} is observationally equivalent to ${seen.get(key)}; pruned.`,
                5,
                { size },
            );
            return false;
        }
        seen.set(key, text);
        kept += 1;
        bySize.set(size, [...(bySize.get(size) ?? []), { text, size, outputs }]);
        const fresh = new Map<string, EntityState>();
        examples.forEach((_example, row) => fresh.set(`${row}-2`, "active"));
        yield frame(fresh, `${text} is new; kept for larger combinations.`, 6, { size });
        return false;
    };

    yield frame(
        new Map(),
        `Searching for a program over x, 0, 1 with + and * up to size ${maxSize}.`,
        0,
        {
            size: 0,
        },
    );

    const terminals: Array<[string, number[]]> = [
        ["x", examples.map((example) => example.x)],
        ["0", examples.map(() => 0)],
        ["1", examples.map(() => 1)],
    ];
    for (const [text, outputs] of terminals) {
        candidateExpr = text;
        candidateOutputs = outputs;
        seen.set(outputs.join(","), text);
        bySize.set(1, [...(bySize.get(1) ?? []), { text, size: 1, outputs }]);
        kept += 1;
        const states = new Map<string, EntityState>();
        examples.forEach((_example, row) => states.set(`${row}-2`, "active"));
        yield frame(states, `Terminal ${text} has outputs [${outputs.join(", ")}].`, 1, {
            size: 1,
        });
        if (outputs.every((value, index) => value === examples[index]?.y)) {
            solution = text;
            const solved = new Map<string, EntityState>();
            examples.forEach((_example, row) => solved.set(`${row}-2`, "sorted"));
            yield frame(solved, `${text} matches every example; returning it.`, 4, { size: 1 });
            break;
        }
    }

    if (solution !== null) {
        yield frame(new Map(), `Done: found ${solution} after testing ${tested} candidates.`, 7, {
            size: 0,
        });
        return;
    }

    outer: for (let size = 3; size <= maxSize; size += 2) {
        yield frame(new Map(), `Growing expressions of size ${size}.`, 2, { size });
        for (let leftSize = 1; leftSize <= size - 2; leftSize += 2) {
            const rightSize = size - 1 - leftSize;
            const leftPool = bySize.get(leftSize) ?? [];
            const rightPool = bySize.get(rightSize) ?? [];
            for (const left of leftPool) {
                for (const right of rightPool) {
                    for (const op of OPERATORS) {
                        const outputs = left.outputs.map((value, index) =>
                            applyOperator(op, value, right.outputs[index] ?? 0),
                        );
                        const text = `(${left.text} ${op} ${right.text})`;
                        const done = yield* consider(text, size, outputs);
                        if (done) break outer;
                    }
                }
            }
        }
    }

    yield frame(
        new Map(),
        solution
            ? `Done: found ${solution} after testing ${tested} candidates.`
            : `Done: no program up to size ${maxSize} matches every example.`,
        7,
        { size: 0 },
    );
}

const module: AlgorithmModule = {
    id: "enumerative-synthesis",
    name: "Enumerative Program Synthesis",
    category: "searching",
    complexity: { time: "exponential in the size bound", space: "O(pool·|examples|)" },
    defaultInput: {
        examples: [
            { x: 0, y: 1 },
            { x: 1, y: 3 },
            { x: 2, y: 5 },
        ],
        maxSize: 7,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up examples (inputs → outputs) and the expression grammar",
        "seed the pool with terminals x, 0, 1",
        "for size ← 3, 5, ... up to maxSize",
        "combine a left and a right expression of smaller sizes with + or *, then evaluate on every example",
        "if it matches every example, return it as the solution",
        "if its output vector duplicates an earlier candidate, discard it",
        "otherwise keep it in the pool for larger combinations",
        "done: report the solution or that none was found",
    ],
    education: {
        intuition:
            "Instead of guessing whole programs, grow them from tiny pieces. Every expression of a given size is a pair of smaller expressions joined by an operator, so enumerating by size touches each program once. If two programs behave identically on all examples, they are interchangeable for every future extension, so one of them can be dropped.",
        invariants: [
            "Every kept expression was evaluated on all examples.",
            "Every pruned expression has a kept equivalent with identical outputs.",
            "Expressions are processed in nondecreasing size order.",
        ],
        correctness:
            "The equivalence pruning preserves the set of output vectors reachable at each size: replacing a pruned expression by its kept twin changes no output under any operator context. The enumeration is exhaustive up to the bound for the grammar, so the first candidate matching all examples is a correct solution, and if none exists the search honestly reports failure.",
        complexityRationale:
            "Without pruning the number of expressions grows exponentially with the size bound. Pruning collapses all expressions sharing an output vector, so the pool is bounded by the number of distinct vectors over the examples, which is finite but still exponential in the worst case. Space is the pool times the example count.",
        uses: [
            "FlashFill-style string and spreadsheet transformation by example",
            "Automatic repair and small DSL program discovery",
            "Teaching the search core behind inductive program synthesis",
        ],
        references: [
            "Albarghouthi, Introduction to Program Synthesis, 2021",
            "Gulwani, Polozov, and Singh, Program Synthesis, Foundations and Trends in Programming Languages, 2017",
            "Udupa et al., TRANSIT: Specifying Protocols with Concolic Snippets, 2013",
        ],
        workedExample:
            "For examples (0 → 1), (1 → 3), (2 → 5), terminals are x, 0, 1. Size-3 expressions include (x + 1) with outputs 1, 2, 3. At size 5 the expression (x + (x + 1)) evaluates to 1, 3, 5 and matches every example, so it is returned.",
    },
};

export default module;
