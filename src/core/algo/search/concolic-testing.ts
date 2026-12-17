/**
 * concolic-testing.ts – Concolic (Dynamic Symbolic) Testing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Runs a program on a concrete input, records the branch conditions along that
 * path together with the direction each one took, and then flips one branch at
 * a time to ask for a new input. Because the input domain is tiny, the
 * constraint solver is an exhaustive scan. Each solved prefix drives another
 * concrete run, so the explored paths grow from real executions rather than
 * from a static approximation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(paths × domain × path length) with the brute-force solver
 *   Space: O(paths × path length) for the prefix queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current input is PINK (highlight).
 *   - Path constraints are YELLOW (comparing); the last one is PURPLE (pivot).
 *   - A reached target is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every enqueued prefix is satisfiable by a real input.
 *   - A reported input always reaches the target.
 *   - Deterministic: the solver returns the first input in row-major order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Constraint {
    test: (x: number, y: number) => boolean;
    text: string;
    taken: boolean;
}

const DOMAIN = 8;

/** Concrete execution of the demo program. */
function execute(x: number, y: number): { constraints: Constraint[]; target: boolean } {
    const constraints: Constraint[] = [];
    let target = false;

    const first = x < 4;
    constraints.push({ test: (a) => a < 4, text: "x < 4", taken: first });

    if (first) {
        const second = y === 2;
        constraints.push({ test: (_a, b) => b === 2, text: "y = 2", taken: second });
        target = second;
    } else {
        const second = x + y === 10;
        constraints.push({ test: (a, b) => a + b === 10, text: "x + y = 10", taken: second });
        target = second;
    }

    return { constraints, target };
}

/** Exhaustive solver: first input in row-major order satisfying the prefix. */
function solve(prefix: Constraint[]): { x: number; y: number } | null {
    for (let x = 0; x < DOMAIN; x += 1) {
        for (let y = 0; y < DOMAIN; y += 1) {
            if (prefix.every((constraint) => constraint.test(x, y) === constraint.taken)) {
                return { x, y };
            }
        }
    }
    return null;
}

function prefixKey(prefix: Constraint[]): string {
    return prefix.map((constraint) => `${constraint.text}:${constraint.taken}`).join("|");
}

/**
 * The Concolic Testing generator.
 *
 * @param input `{ seed: number }` – the first concrete input is `(seed, seed)`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { seed?: number } | null) ?? {};
    const seed = typeof task.seed === "number" ? Math.abs(Math.floor(task.seed)) % DOMAIN : 0;

    const queue: Constraint[][] = [[]];
    const seen = new Set<string>([""]);
    let explored = 0;
    let found: { x: number; y: number } | null = null;
    let step = 0;

    const frame = (
        x: number,
        y: number,
        constraints: Constraint[],
        target: boolean,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [
            {
                id: "input-x",
                type: "cell" as const,
                label: `x=${x}`,
                value: x,
                state: "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { variable: "x" },
            },
            {
                id: "input-y",
                type: "cell" as const,
                label: `y=${y}`,
                value: y,
                state: "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { variable: "y" },
            },
            ...constraints.map((constraint, index) => ({
                id: `constraint-${index}`,
                type: "cell" as const,
                label: `${constraint.text} = ${constraint.taken ? "T" : "F"}`,
                value: constraint.taken ? 1 : 0,
                state: (index === constraints.length - 1 ? "pivot" : "comparing") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, taken: constraint.taken },
            })),
            ...(target
                ? [
                      {
                          id: "target",
                          type: "cell" as const,
                          label: "target",
                          value: 1,
                          state: "sorted" as EntityState,
                          x: 0,
                          y: 0,
                          width: 0,
                          height: 0,
                          metadata: { reached: true },
                      },
                  ]
                : []),
        ];

        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                input: `${x},${y}`,
                path: constraints.map(
                    (constraint) => `${constraint.text}:${constraint.taken ? "T" : "F"}`,
                ),
                queue: queue.length,
                explored,
                found: found ? `${found.x},${found.y}` : "none",
                ...extra,
            },
        };
    };

    yield frame(
        seed,
        seed,
        [],
        false,
        `Start: the path queue holds the empty prefix; begin at (${seed}, ${seed}).`,
        0,
    );

    while (queue.length > 0) {
        const prefix = queue.pop() as Constraint[];
        yield frame(
            seed,
            seed,
            prefix,
            false,
            `Pop a prefix with ${prefix.length} constraint(s).`,
            1,
            {
                prefix: prefix.map(
                    (constraint) => `${constraint.text}:${constraint.taken ? "T" : "F"}`,
                ),
            },
        );

        const solved = solve(prefix);
        if (!solved) {
            continue;
        }

        yield frame(
            solved.x,
            solved.y,
            prefix,
            false,
            `Solve the prefix by brute force: (${solved.x}, ${solved.y}).`,
            2,
            { solution: `${solved.x},${solved.y}` },
        );

        const runResult = execute(solved.x, solved.y);
        explored += 1;

        yield frame(
            solved.x,
            solved.y,
            runResult.constraints,
            runResult.target,
            `Execute (${solved.x}, ${solved.y}) and record ${runResult.constraints.length} branch outcome(s).`,
            3,
            { target: runResult.target },
        );

        if (runResult.target) {
            found = solved;
            yield frame(
                solved.x,
                solved.y,
                runResult.constraints,
                true,
                `Target reached with (${solved.x}, ${solved.y}); stop.`,
                4,
                { target: true },
            );
            break;
        }

        let added = 0;
        for (let index = runResult.constraints.length - 1; index >= 0; index -= 1) {
            const next = [
                ...runResult.constraints.slice(0, index),
                {
                    ...(runResult.constraints[index] as Constraint),
                    taken: !(runResult.constraints[index] as Constraint).taken,
                },
            ];
            const key = prefixKey(next);
            if (!seen.has(key)) {
                seen.add(key);
                queue.push(next);
                added += 1;
            }
        }

        yield frame(
            solved.x,
            solved.y,
            runResult.constraints,
            false,
            `Flip each branch: ${added} new prefix(es) enqueued.`,
            5,
            { added },
        );
    }

    yield frame(
        found ? found.x : seed,
        found ? found.y : seed,
        [],
        found !== null,
        found
            ? `Done: (${found.x}, ${found.y}) reaches the target after ${explored} concrete run(s).`
            : `Done: no input reaches the target after ${explored} concrete run(s).`,
        6,
        { found: found ? `${found.x},${found.y}` : "none" },
    );
}

/** The Concolic Testing module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A concrete run is cheap and gives exact values; its branch conditions tell you which neighboring path to try next. Negate the last branch, solve for an input that follows the same prefix, run again, and repeat. This walks the feasible path tree while staying grounded in real executions.",
        invariants: [
            "Every prefix in the queue is satisfied by some concrete input.",
            "Each recorded constraint matches the branch actually taken.",
            "Exploration only adds prefixes obtained by flipping one branch.",
        ],
        correctness:
            "A prefix is generated from an actual run, so it is satisfiable and the solver can find a witness. Executing that witness reproduces the prefix and then follows the program's real branch outcomes. Flipping a branch yields a new path prefix, and every feasible path differs from an explored one at some first flipped branch, so the queue eventually reaches every feasible path, including any path to the target.",
        complexityRationale:
            "There are at most 2^branches path prefixes. Solving one prefix scans the whole input domain (64 inputs here) and checks at most path-length constraints. With P explored prefixes the total is O(P × domain × path length), and the queue stores O(P × path length) constraints.",
        uses: [
            "Automatic test generation with coverage goals",
            "Finding crashing inputs in parsers and protocol handlers",
            "Hybrid fuzzing, where concrete runs guide symbolic constraints",
        ],
        references: [
            "Godefroid, Klarlund, and Sen, DART: directed automated random testing, PLDI, 2005",
            "Sen, Marinov, and Agha, CUTE: a concolic unit testing engine for C, ESEC/FSE, 2005",
            "King, Symbolic execution and program testing, Communications of the ACM, 1976",
        ],
        workedExample:
            "Starting at (0, 0): x < 4 is true and y = 2 is false, giving the prefix [x<4:T, y=2:F]. Flipping the last branch produces [x<4:T, y=2:T], solved by (0, 2), which reaches the target on the next run.",
    },
    id: "concolic-testing",
    name: "Concolic Testing",
    category: "searching",
    complexity: { time: "O(paths × domain × path length)", space: "O(paths × path length)" },
    defaultInput: { seed: 0 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: the path queue holds the empty prefix; pick an initial input",
        "while the queue is not empty: pop a prefix",
        "solve the prefix by brute force over the input domain",
        "execute the input concretely, recording each branch and its outcome",
        "if the run hits the target: report the input and stop",
        "for each branch on the path: enqueue the prefix with that branch flipped",
        "done: report the target input or that it is unreachable",
    ],
};

export default module;
