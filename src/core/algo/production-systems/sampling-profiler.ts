/**
 * sampling-profiler.ts - Statistical Sampling Profiler
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sampling profiler interrupts a running program at intervals and records
 * the current call stack. Aggregating many stacks estimates where time goes:
 * the leaf of a stack is charged self time, and every function on the stack is
 * charged inclusive time. Functions with high inclusive counts sit near the
 * root of a hot path, while high self counts point at the actual work. The
 * result is a flame-graph style ranking built from a handful of samples.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * Samples are supplied as data, so the model is deterministic and has no
 * timers. Recursive appearances of one function in a single stack are counted
 * once for inclusive time, matching how profilers avoid double counting.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples * depth + functions log functions)
 *   Space: O(functions)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each function is a cell labeled with its self and inclusive counts.
 *   - The sampled stack lights up while it is folded into the table.
 *   - The hottest function is green in the final ranking.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ProfilerInput {
    samples?: string[][];
}

/** Fold one stack into the running counters. */
function foldStack(
    stack: string[],
    self: Map<string, number>,
    inclusive: Map<string, number>,
): { leaf: string; touched: string[] } {
    const leaf = stack[stack.length - 1] ?? "";
    if (leaf.length > 0) self.set(leaf, (self.get(leaf) ?? 0) + 1);
    const touched = [...new Set(stack)];
    for (const name of touched) inclusive.set(name, (inclusive.get(name) ?? 0) + 1);
    return { leaf, touched };
}

/** Aggregate sampled stacks into a hot-path ranking. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ProfilerInput | null) ?? {};
    const raw = Array.isArray(task.samples)
        ? task.samples
        : [
              ["main", "parse", "scan"],
              ["main", "parse", "scan"],
              ["main", "render", "blit"],
              ["main", "render", "layout"],
              ["main", "parse", "lex"],
              ["main", "render", "blit"],
          ];
    const samples = raw
        .slice(0, 8)
        .map((stack) =>
            (Array.isArray(stack) ? stack : [])
                .slice(0, 6)
                .map((name) => String(name))
                .filter((name) => name.length > 0),
        )
        .filter((stack) => stack.length > 0);

    const order: string[] = [];
    for (const stack of samples) {
        for (const name of stack) {
            if (!order.includes(name)) order.push(name);
        }
    }
    const indexOf = new Map(order.map((name, index) => [name, index]));
    const self = new Map<string, number>();
    const inclusive = new Map<string, number>();
    for (const name of order) {
        self.set(name, 0);
        inclusive.set(name, 0);
    }

    function picture(highlight: Set<string>, ranked: boolean): VisualEntity[] {
        const names = ranked
            ? [...order].sort(
                  (a, b) => (inclusive.get(b) ?? 0) - (inclusive.get(a) ?? 0) || a.localeCompare(b),
              )
            : order;
        return names.map((name, position) => {
            const state: EntityState =
                ranked && position === 0 ? "sorted" : highlight.has(name) ? "comparing" : "idle";
            return {
                id: `fn-${indexOf.get(name) ?? 0}`,
                type: "cell" as const,
                label: `${name} ${self.get(name) ?? 0}/${inclusive.get(name) ?? 0}`,
                value: inclusive.get(name) ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: position },
            };
        });
    }

    const counts = (): Record<string, number> =>
        Object.fromEntries(order.map((name) => [name, inclusive.get(name) ?? 0]));
    const selfCounts = (): Record<string, number> =>
        Object.fromEntries(order.map((name) => [name, self.get(name) ?? 0]));

    let step = 0;
    const frame = (
        line: number,
        description: string,
        highlight: Set<string>,
        ranked: boolean,
        extra: Record<
            string,
            number | string | boolean | number[] | string[] | Record<string, number>
        >,
    ): VisualFrame => ({
        stepNumber: step,
        entities: picture(highlight, ranked),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            functions: order.length,
            samples: samples.length,
            self: selfCounts(),
            inclusive: counts(),
            ...extra,
        },
    });

    yield frame(
        0,
        `Zero self and inclusive counts for ${order.length} functions.`,
        new Set(),
        false,
        { sampleIndex: -1, stack: [] },
    );
    step += 1;

    for (let index = 0; index < samples.length; index += 1) {
        const stack = samples[index] ?? [];
        const leaf = stack[stack.length - 1] ?? "";
        yield frame(
            1,
            `Sample ${index + 1}: charge one unit of self time to the leaf ${leaf}.`,
            new Set([leaf]),
            false,
            { sampleIndex: index, stack },
        );
        step += 1;
        const { touched } = foldStack(stack, self, inclusive);
        yield frame(
            2,
            `Fold the stack ${stack.join(" > ")} into inclusive time for ${touched.join(", ")}.`,
            new Set(touched),
            false,
            { sampleIndex: index, stack },
        );
        step += 1;
    }

    yield frame(
        3,
        "All samples are folded, so sort the functions by inclusive count.",
        new Set(),
        false,
        { sampleIndex: samples.length, stack: [] },
    );
    step += 1;

    const hot =
        [...order].sort(
            (a, b) => (inclusive.get(b) ?? 0) - (inclusive.get(a) ?? 0) || a.localeCompare(b),
        )[0] ?? "";
    yield frame(
        4,
        `The hottest function is ${hot} with ${inclusive.get(hot) ?? 0} inclusive samples and ${self.get(hot) ?? 0} self samples.`,
        new Set([hot]),
        true,
        { sampleIndex: samples.length, stack: [], hot },
    );
    step += 1;

    yield frame(
        5,
        `Done: ${samples.length} samples produced a ranking over ${order.length} functions.`,
        new Set(),
        true,
        { sampleIndex: samples.length, stack: [], hot },
    );
}

/** The sampling profiler module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "You rarely know which function is slow from reading code, but you can interrupt the program often and write down where it is. The fraction of samples that land in a function estimates the fraction of time it spends there. Charging every function on a sampled stack gives inclusive time, which shows the hot call path, while charging only the leaf gives self time, which shows the function doing the work.",
        invariants: [
            "A function's self count never exceeds its inclusive count.",
            "Every sample adds exactly one to the inclusive count of each distinct function on its stack.",
            "The root of every stack has inclusive count equal to the number of samples containing it.",
        ],
        correctness:
            "Each sample is an independent observation of the running call stack. Summing indicators over samples gives an unbiased estimate of the time a function is on the stack, and the leaf indicator estimates time executing in that function. Because self is a subset of the stack entries counted for inclusive, self never exceeds inclusive. Sorting by inclusive therefore ranks functions by estimated total time.",
        complexityRationale:
            "Folding a stack of depth d costs O(d) set insertions, so all samples cost O(samples * depth). Sorting the f functions costs O(f log f), and the counters need O(f) space.",
        uses: [
            "Finding hot functions in production services",
            "Building flame graphs from perf or pprof samples",
            "Estimating where a build or query spends time",
        ],
        references: [
            "Graham, Execution Profiling for High-Level Languages, 1982",
            "Gregg, The Flame Graph, Communications of the ACM, 2016",
        ],
        workedExample:
            "With samples main > parse > scan twice and main > render > blit once, scan has two self and two inclusive, parse has zero self and two inclusive, blit has one self and one inclusive, and main has zero self and three inclusive. Sorting ranks main first, then parse and scan tied at two.",
    },
    id: "sampling-profiler",
    name: "Sampling Profiler",
    category: "production-systems",
    complexity: { time: "O(samples * depth + f log f)", space: "O(functions)" },
    defaultInput: {
        samples: [
            ["main", "parse", "scan"],
            ["main", "parse", "scan"],
            ["main", "render", "blit"],
            ["main", "render", "layout"],
            ["main", "parse", "lex"],
            ["main", "render", "blit"],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with zero self and inclusive counts for every function",
        "for each sampled stack, add one to the self count of its leaf",
        "add one to the inclusive count of every function on that stack",
        "after all samples, sort the functions by inclusive count",
        "report each function's self and inclusive shares of the samples",
        "done: the top entry is the hottest path in the profile",
    ],
};

export default module;
