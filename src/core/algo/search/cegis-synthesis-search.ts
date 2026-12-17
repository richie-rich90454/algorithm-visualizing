/**
 * cegis-synthesis-search.ts – CEGIS Synthesis Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counterexample-Guided Inductive Synthesis (CEGIS) alternates between two
 * searches. The synthesizer picks a candidate consistent with a small set of
 * kept examples. The verifier checks that candidate against the full
 * specification. If an example fails, it becomes a counterexample and is added
 * to the kept set, and the loop repeats. The candidate space here is the set of
 * integer lines y = a·x + b inside a small bounded box.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · candidates · examples)
 *   Space: O(candidates + examples)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate grid is drawn as cells.
 *   - Candidates ruled out by kept examples are RED.
 *   - The current candidate is YELLOW; the solution is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only examples from the specification are ever added to the kept set.
 *   - A returned candidate satisfies every specification example.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Example {
    x: number;
    y: number;
}

interface Candidate {
    a: number;
    b: number;
}

function evaluate(candidate: Candidate, x: number): number {
    return candidate.a * x + candidate.b;
}

function makeGrid(
    aMin: number,
    aMax: number,
    bMin: number,
    bMax: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let a = aMin; a <= aMax; a += 1) {
        for (let b = bMin; b <= bMax; b += 1) {
            const id = `cell-${a}-${b}`;
            cells.push({
                id,
                type: "cell",
                label: `${a}:${b}`,
                value: id,
                state: states.get(id) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: a - aMin, col: b - bMin, a, b },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            examples?: Example[];
            aRange?: [number, number];
            bRange?: [number, number];
        } | null) ?? {};
    const spec: Example[] = Array.isArray(task.examples)
        ? task.examples.map((example) => ({ x: Number(example.x), y: Number(example.y) }))
        : [
              { x: 0, y: 1 },
              { x: 1, y: 3 },
              { x: 2, y: 5 },
              { x: 3, y: 7 },
              { x: 4, y: 9 },
          ];
    const [aMin, aMax] = Array.isArray(task.aRange) ? task.aRange : [-2, 2];
    const [bMin, bMax] = Array.isArray(task.bRange) ? task.bRange : [-3, 3];

    const candidates: Candidate[] = [];
    for (let a = aMin; a <= aMax; a += 1) {
        for (let b = bMin; b <= bMax; b += 1) candidates.push({ a, b });
    }

    const kept: Example[] = spec.length > 0 ? [spec[0] as Example] : [];
    let solution: Candidate | null = null;
    let failed = false;
    let step = 0;

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeGrid(aMin, aMax, bMin, bMax, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            kept: kept.map((example) => ({ x: example.x, y: example.y })),
            candidateCount: candidates.length,
            ...extra,
        },
    });

    yield frame(
        new Map(),
        `Synthesize y = a·x + b from ${spec.length} specification example(s); a ∈ [${aMin},${aMax}], b ∈ [${bMin},${bMax}].`,
        0,
    );

    yield frame(
        new Map(),
        `Kept set starts with ${kept.map((example) => `(${example.x}, ${example.y})`).join(", ") || "no examples"}.`,
        1,
    );

    let iterations = 0;
    while (iterations <= candidates.length + 1) {
        iterations += 1;

        const consistent = candidates.filter((candidate) =>
            kept.every((example) => evaluate(candidate, example.x) === example.y),
        );
        const states = new Map<string, EntityState>();
        for (const candidate of candidates) {
            if (!consistent.includes(candidate))
                states.set(`cell-${candidate.a}-${candidate.b}`, "error");
        }
        const current = consistent[0];
        if (current) states.set(`cell-${current.a}-${current.b}`, "comparing");
        yield frame(
            states,
            `Synthesizer: ${consistent.length} candidate(s) agree with the ${kept.length} kept example(s).`,
            2,
            { consistent: consistent.length, iteration: iterations },
        );

        if (!current) {
            failed = true;
            yield frame(new Map(), "No candidate in the space agrees with the kept examples.", 3);
            break;
        }

        yield frame(
            states,
            `At least one candidate remains (${consistent.length}); proceed to verification.`,
            3,
            { consistent: consistent.length },
        );

        const counterexample =
            spec.find((example) => evaluate(current, example.x) !== example.y) ?? null;
        const verifyStates = new Map<string, EntityState>();
        verifyStates.set(`cell-${current.a}-${current.b}`, counterexample ? "error" : "sorted");
        yield frame(
            verifyStates,
            counterexample
                ? `Verifier: candidate (a=${current.a}, b=${current.b}) fails at (${counterexample.x}, ${counterexample.y}).`
                : `Verifier: candidate (a=${current.a}, b=${current.b}) satisfies every specification example.`,
            4,
            {
                candidate: { a: current.a, b: current.b },
                counterexample: counterexample
                    ? { x: counterexample.x, y: counterexample.y }
                    : null,
            },
        );

        if (!counterexample) {
            solution = current;
            yield frame(
                new Map([[`cell-${current.a}-${current.b}`, "sorted"]]),
                `Synthesized y = ${current.a}·x + ${current.b}.`,
                6,
                { candidate: { a: current.a, b: current.b } },
            );
            break;
        }

        kept.push(counterexample);
        yield frame(
            new Map([[`cell-${current.a}-${current.b}`, "error"]]),
            `Added counterexample (${counterexample.x}, ${counterexample.y}); kept set now has ${kept.length}.`,
            5,
            { counterexample: { x: counterexample.x, y: counterexample.y } },
        );
    }

    yield frame(
        solution ? new Map([[`cell-${solution.a}-${solution.b}`, "sorted"]]) : new Map(),
        solution
            ? `Done: solution a = ${solution.a}, b = ${solution.b}.`
            : failed
              ? "Done: the bounded candidate space contains no consistent line."
              : "Done: iteration limit reached.",
        7,
        {
            solved: solution !== null,
            solution: solution ? { a: solution.a, b: solution.b } : null,
            iterations,
        },
    );
}

const module: AlgorithmModule = {
    id: "cegis-synthesis-search",
    name: "CEGIS Synthesis Search",
    category: "searching",
    complexity: {
        time: "O(iterations · candidates · examples)",
        space: "O(candidates + examples)",
    },
    defaultInput: {
        examples: [
            { x: 0, y: 1 },
            { x: 1, y: 3 },
            { x: 2, y: 5 },
            { x: 3, y: 7 },
            { x: 4, y: 9 },
        ],
        aRange: [-2, 2],
        bRange: [-3, 3],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "given a specification of examples (x, y) and a candidate space",
        "keep a small set of examples, initially just the first one",
        "synthesize: choose a candidate agreeing with every kept example",
        "if no candidate remains, report that the space cannot meet the examples",
        "verify the candidate against all specification examples",
        "if a counterexample fails, add it to the kept set and repeat",
        "otherwise the candidate satisfies the specification",
        "done: report the synthesized candidate or failure",
    ],
    education: {
        intuition:
            "Checking every candidate against every example is wasteful. CEGIS starts from one example, picks any candidate that fits it, and lets the verifier expose the most informative failure. Each counterexample cuts away a whole region of the candidate space, so a handful of examples can pin down the answer.",
        invariants: [
            "Every kept example comes from the specification.",
            "The current candidate agrees with all kept examples.",
            "Adding a counterexample never removes a true solution from the space.",
        ],
        correctness:
            "The synthesizer returns a candidate consistent with the kept set. If the verifier finds no counterexample, that candidate satisfies every specification example, so it is a valid solution. If it finds one, that example is added, and any true solution must satisfy it too, so the search space still contains every solution. The candidate space is finite, so the loop either returns a solution or exhausts the space.",
        complexityRationale:
            "Each iteration filters the candidates against the kept examples and then scans the specification once for the verifier, costing O(candidates · kept + examples). There are at most one iteration per candidate before the space is exhausted, giving the stated bound. Space holds the grid and the kept examples.",
        uses: [
            "Program synthesis from input-output examples",
            "Invariant generation and repair in verification",
            "Sketch-based code completion with a bounded template",
        ],
        references: [
            "Solar-Lezama, A., Tancau, L., Bodik, R., Seshia, S., Saraswat, V., Combinatorial Sketching for Finite Programs, ASPLOS 2006",
            "Alur, R., Bodik, R., Juniwal, G., et al., Syntax-Guided Synthesis, FMCAD 2013",
        ],
        workedExample:
            "Starting from (0, 1), the first consistent candidate is (-2, 1). It fails at (1, 3), which is added. The only remaining consistent candidate is (2, 1), and it passes all five examples.",
    },
};

export default module;
