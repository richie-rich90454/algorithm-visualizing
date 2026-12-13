/**
 * loop-unswitching.ts - Loop Unswitching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A loop often contains a branch whose condition does not depend on the loop
 * index. Testing it on every iteration repeats work and splits the loop body
 * into two paths that the scheduler cannot optimize together. Unswitching
 * hoists the test out of the loop and duplicates the loop into one specialized
 * copy per outcome:
 *
 *   for i in 0..n-1: if C then A(i) else B(i)
 *     becomes
 *   if C then for i in 0..n-1: A(i) else for i in 0..n-1: B(i)
 *
 * The executed body operations are unchanged and keep their order; only the
 * number of condition evaluations drops from n to one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · b) to emit n copies of a body of b statements
 *   Space: O(n · b) for the emitted instruction list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per emitted instruction, revealed as it is appended.
 *   - Loop headers are PURPLE (pivot); the newest instruction is YELLOW.
 *   - Settled instructions are GREEN; the skipped body is GRAY.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    tripCount?: number;
    condition?: boolean;
    thenBody?: string[];
    elseBody?: string[];
}

interface Instruction {
    id: string;
    text: string;
    kind: "header" | "body" | "skipped";
}

const DEFAULT_THEN = ["load a[i]", "a[i] = a[i] + 1"];
const DEFAULT_ELSE = ["a[i] = 0"];

function normalize(input: unknown): {
    tripCount: number;
    condition: boolean;
    thenBody: string[];
    elseBody: string[];
} {
    const task = (input as Task | null) ?? {};
    const tripCount = Number.isFinite(task.tripCount)
        ? Math.max(0, Math.min(32, Math.floor(Number(task.tripCount))))
        : 4;
    const condition = typeof task.condition === "boolean" ? task.condition : true;
    const clean = (body: unknown, fallback: string[]): string[] => {
        const lines = Array.isArray(body)
            ? body.filter((line): line is string => typeof line === "string" && line.trim().length > 0)
            : [];
        return lines.length > 0 ? lines : [...fallback];
    };
    return {
        tripCount,
        condition,
        thenBody: clean(task.thenBody, DEFAULT_THEN),
        elseBody: clean(task.elseBody, DEFAULT_ELSE),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { tripCount, condition, thenBody, elseBody } = normalize(input);
    const program: Instruction[] = [];
    let step = 0;
    let last = "";

    const snap = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = program.map((instruction, index) => {
            let state: EntityState = "idle";
            if (instruction.id === last) state = "comparing";
            else if (instruction.kind === "header") state = "pivot";
            else if (instruction.kind === "skipped") state = "unvisited";
            else if (index < program.length - 1) state = "sorted";
            return {
                id: instruction.id,
                type: "cell" as const,
                label: instruction.text,
                value: instruction.text,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { position: index, kind: instruction.kind },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                tripCount,
                condition,
                branch: condition ? "then" : "else",
                bodyCopies: program.filter((instruction) => instruction.kind === "body").length,
                ...extra,
            },
        };
    };

    const push = (instruction: Instruction): void => {
        program.push(instruction);
        last = instruction.id;
    };

    yield snap(`Loop of ${tripCount} iteration(s) with a loop-invariant condition.`, 0);
    yield snap(`Evaluate the invariant condition once, before the loop: ${condition}.`, 1);

    push({ id: "then-header", text: `if C: for i = 0 to ${tripCount - 1}`, kind: "header" });
    yield snap("Emit the header of the then-loop.", 2);
    if (condition) {
        if (tripCount === 0) {
            yield snap("The trip count is zero, so the then-loop runs no iterations.", 3);
        }
        for (let i = 0; i < tripCount; i += 1) {
            for (let j = 0; j < thenBody.length; j += 1) {
                push({ id: `then-${i}-${j}`, text: `i = ${i}: ${thenBody[j]}`, kind: "body" });
                yield snap(`Then body, iteration ${i} statement ${j}.`, 3, { iteration: i, statement: j });
            }
        }
    } else {
        yield snap("The condition is false, so the then-loop is skipped.", 3);
    }

    push({ id: "else-header", text: `else: for i = 0 to ${tripCount - 1}`, kind: "header" });
    yield snap("Emit the header of the else-loop.", 4);
    if (!condition) {
        if (tripCount === 0) {
            yield snap("The trip count is zero, so the else-loop runs no iterations.", 5);
        }
        for (let i = 0; i < tripCount; i += 1) {
            for (let j = 0; j < elseBody.length; j += 1) {
                push({ id: `else-${i}-${j}`, text: `i = ${i}: ${elseBody[j]}`, kind: "body" });
                yield snap(`Else body, iteration ${i} statement ${j}.`, 5, { iteration: i, statement: j });
            }
        }
    } else {
        yield snap("The condition is true, so the else-loop is skipped.", 5);
    }

    yield snap(
        `Done: one test selects a specialized loop that runs ${tripCount} iteration(s) of the ${condition ? "then" : "else"} body.`,
        6,
        { tests: 1 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a branch inside a loop tests something that never changes during the loop, the same decision is made on every iteration. Unswitching makes that decision once and gives each outcome its own copy of the loop. The running code is the same, but each copy is simpler: no branch inside, so it can be scheduled, vectorized, and predicted better.",
        invariants: [
            "The multiset of executed body operations is unchanged by the transformation.",
            "Every original iteration index appears exactly once across the two specialized loops.",
            "The condition is evaluated once instead of once per iteration.",
        ],
        correctness:
            "If C is true at entry it stays true for every iteration, because the loop body cannot change a loop-invariant value. The then-loop therefore executes A(i) for each i, matching the original branch on every iteration. The symmetric argument covers C false with B(i). Since exactly one specialized loop runs, the concatenation of executed operations equals the original sequence, and the skipped copy contributes nothing.",
        complexityRationale:
            "The transformation emits one copy of the chosen body per iteration plus two headers, so the emitted code and the work are proportional to n times the body size b. Storing the instruction list costs the same O(n · b) space.",
        uses: [
            "Hoisting flag or mode checks out of hot loops",
            "Specializing kernels for boundary versus interior iterations",
            "Enabling vectorization by removing an inner branch",
            "Reducing branch mispredictions in tight loops",
        ],
        references: [
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, loop optimizations chapter",
            "Muchnick, Advanced Compiler Design and Implementation, Chapter on loop transformations",
            "Allen and Kennedy, Optimizing Compilers for Modern Architectures",
        ],
        workedExample:
            "With n = 4 and C true, the original loop tests C four times and runs A four times. After unswitching, C is tested once, the then-loop runs A(0) through A(3), and the else-loop is skipped, so the same four operations execute with a single test.",
    },
    id: "loop-unswitching",
    name: "Loop Unswitching",
    category: "compilers",
    complexity: { time: "O(n · b)", space: "O(n · b)" },
    defaultInput: { tripCount: 4, condition: true, thenBody: DEFAULT_THEN, elseBody: DEFAULT_ELSE },
    visualType: "grid",
    run,
    pseudocode: [
        "read the loop body, the trip count n, and the loop-invariant condition C",
        "evaluate C once before the loop",
        "emit the header of the then-loop",
        "  for i from 0 to n - 1: emit A(i)",
        "emit the header of the else-loop",
        "  for i from 0 to n - 1: emit B(i)",
        "done: one test now selects the specialized loop",
    ],
};

export default module;
