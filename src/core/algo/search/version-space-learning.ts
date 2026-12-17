/**
 * version-space-learning.ts – Version Space Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Version space learning (candidate elimination) keeps every hypothesis that
 * is still consistent with the examples seen so far. A hypothesis here is a
 * conjunction of attribute tests, where "?" means the attribute is ignored.
 * A positive example removes hypotheses that do not cover it; a negative
 * example removes hypotheses that do cover it. The surviving set shrinks
 * until the most specific boundary S and the most general boundary G meet.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e·h·a) – e examples, h hypotheses, a attributes per check
 *   Space: O(h·a) – the version space and its boundaries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Surviving hypotheses are PINK (highlight).
 *   - The most specific boundary S is GREEN (sorted).
 *   - The most general boundary G is PURPLE (pivot).
 *   - Hypotheses eliminated by the current example are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The version space is exactly the set of hypotheses consistent with all
 *     examples; S and G summarize it without listing every member.
 *   - Converges when S equals G, which pins down a single hypothesis.
 *   - Finite only because the hypothesis space is finite.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Example {
    values: string[];
    positive: boolean;
}

/** A hypothesis is one entry per attribute: a concrete value or "?". */
type Hypothesis = string[];

function enumerateHypotheses(domains: string[][]): Hypothesis[] {
    let result: Hypothesis[] = [[]];
    for (const domain of domains) {
        const next: Hypothesis[] = [];
        for (const prefix of result) {
            for (const value of ["?", ...domain]) next.push([...prefix, value]);
        }
        result = next;
    }
    return result;
}

/** True when hypothesis h covers the example's attribute values. */
function covers(h: Hypothesis, values: string[]): boolean {
    return h.every((test, index) => test === "?" || test === values[index]);
}

/** True when a is at least as general as b. */
function atLeastAsGeneral(a: Hypothesis, b: Hypothesis): boolean {
    return a.every((test, index) => test === "?" || test === b[index]);
}

function key(h: Hypothesis): string {
    return h.join("/");
}

function makeCells(
    hypotheses: Hypothesis[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return hypotheses.map((h, index) => ({
        id: `hyp-${index}`,
        type: "cell" as const,
        label: key(h),
        value: index,
        state: states.get(index) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { domains?: string[][]; examples?: Example[] } | null) ?? {};
    const domains =
        Array.isArray(task.domains) && task.domains.length > 0
            ? task.domains.map((domain) => (Array.isArray(domain) ? domain.map(String) : []))
            : [
                  ["sunny", "rainy"],
                  ["warm", "cold"],
              ];
    const examples =
        Array.isArray(task.examples) && task.examples.length > 0
            ? task.examples
            : [
                  { values: ["sunny", "warm"], positive: true },
                  { values: ["sunny", "cold"], positive: true },
                  { values: ["rainy", "warm"], positive: false },
                  { values: ["rainy", "cold"], positive: false },
              ];

    const all = enumerateHypotheses(domains);
    let versionSpace = [...all];
    let step = 0;

    const boundaries = (space: Hypothesis[]): { s: Hypothesis[]; g: Hypothesis[] } => {
        const s = space.filter(
            (h) => !space.some((other) => other !== h && atLeastAsGeneral(h, other)),
        );
        const g = space.filter(
            (h) => !space.some((other) => other !== h && atLeastAsGeneral(other, h)),
        );
        return { s, g };
    };

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(all, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        step += 1;
        return frame;
    };

    const stateMap = (
        space: Hypothesis[],
        removed: Set<number>,
        s: Hypothesis[],
        g: Hypothesis[],
    ): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        all.forEach((h, index) => {
            if (removed.has(index)) states.set(index, "error");
            else if (!space.includes(h)) states.set(index, "unvisited");
            else if (s.includes(h)) states.set(index, "sorted");
            else if (g.includes(h)) states.set(index, "pivot");
            else states.set(index, "highlight");
        });
        return states;
    };

    let { s, g } = boundaries(versionSpace);
    yield emit(
        stateMap(versionSpace, new Set(), s, g),
        `Start with all ${all.length} hypotheses in the version space.`,
        0,
        { examples: 0, versionSpace: versionSpace.map(key), s: s.map(key), g: g.map(key) },
    );

    for (let e = 0; e < examples.length; e += 1) {
        const example = examples[e] as Example;
        const values = Array.isArray(example.values) ? example.values.map(String) : [];
        const positive = example.positive === true;

        yield emit(
            stateMap(versionSpace, new Set(), s, g),
            `Example ${e + 1}: ${values.join(", ")} is ${positive ? "positive" : "negative"}.`,
            1,
            { example: e + 1, positive, values },
        );

        const removed = new Set<number>();
        const next: Hypothesis[] = [];
        for (const h of versionSpace) {
            const isCovered = covers(h, values);
            const keep = positive ? isCovered : !isCovered;
            if (keep) next.push(h);
            else removed.add(all.indexOf(h));
        }
        versionSpace = next;

        yield emit(
            stateMap(versionSpace, removed, s, g),
            positive
                ? `Positive example: keep only hypotheses that cover it (${removed.size} removed).`
                : `Negative example: drop hypotheses that cover it (${removed.size} removed).`,
            positive ? 2 : 3,
            { example: e + 1, removed: removed.size, versionSpace: versionSpace.map(key) },
        );

        const nextBoundaries = boundaries(versionSpace);
        s = nextBoundaries.s;
        g = nextBoundaries.g;

        yield emit(
            stateMap(versionSpace, removed, s, g),
            `S = { ${s.map(key).join(", ") || "empty"} }: the most specific survivors.`,
            4,
            { s: s.map(key), versionSpace: versionSpace.map(key) },
        );
        yield emit(
            stateMap(versionSpace, removed, s, g),
            `G = { ${g.map(key).join(", ") || "empty"} }: the most general survivors.`,
            5,
            { g: g.map(key), versionSpace: versionSpace.map(key) },
        );

        const converged =
            s.length === 1 && g.length === 1 && key(s[0] as Hypothesis) === key(g[0] as Hypothesis);
        yield emit(
            stateMap(versionSpace, removed, s, g),
            converged
                ? "S and G coincide, so the concept is identified."
                : "S and G still differ; more examples would narrow the space.",
            6,
            { converged, s: s.map(key), g: g.map(key) },
        );
        if (converged) break;
    }

    yield emit(
        stateMap(versionSpace, new Set(), s, g),
        versionSpace.length === 0
            ? "The version space is empty: the examples contradict each other."
            : `Finished with ${versionSpace.length} consistent hypothesis(es): ${versionSpace.map(key).join(", ")}.`,
        7,
        { versionSpace: versionSpace.map(key), s: s.map(key), g: g.map(key) },
    );
}

const module: AlgorithmModule = {
    id: "version-space-learning",
    name: "Version Space Learning",
    category: "searching",
    complexity: { time: "O(e·h·a)", space: "O(h·a)" },
    defaultInput: {
        domains: [
            ["sunny", "rainy"],
            ["warm", "cold"],
        ],
        examples: [
            { values: ["sunny", "warm"], positive: true },
            { values: ["sunny", "cold"], positive: true },
            { values: ["rainy", "warm"], positive: false },
            { values: ["rainy", "cold"], positive: false },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with every hypothesis in the version space",
        "take the next labeled example",
        "if positive: keep only hypotheses that cover the example",
        "if negative: drop every hypothesis that covers the example",
        "recompute S as the most specific survivors",
        "recompute G as the most general survivors",
        "stop when S and G coincide or examples run out",
        "done: return the version space or the converged hypothesis",
    ],
    education: {
        intuition:
            "Instead of guessing a concept, keep every hypothesis that has not been ruled out. Each labeled example is a filter: a positive example rules out hypotheses that do not explain it, and a negative example rules out hypotheses that do. The surviving set is the version space, and its most specific and most general members summarize it.",
        invariants: [
            "Every hypothesis in the version space is consistent with all examples seen so far.",
            "S contains only the most specific survivors and G only the most general ones.",
            "Every consistent hypothesis lies between some member of S and some member of G in the generality order.",
        ],
        correctness:
            "An example eliminates exactly the hypotheses that disagree with its label, so the version space after each step is exactly the set of hypotheses consistent with the whole example sequence. The boundaries are derived from that set by the generality order, so when S and G coincide every consistent hypothesis is that single element and the concept is identified.",
        complexityRationale:
            "There are h hypotheses and a attributes, so covering or comparing one hypothesis costs O(a). Each of the e examples filters the space once, giving O(e·h·a) time. Storing the version space and both boundaries costs O(h·a) space.",
        uses: [
            "Concept learning from labeled examples",
            "Active learning, where examples are chosen to split the version space",
            "Explaining why a hypothesis was ruled out",
        ],
        references: [
            "Mitchell, Version Spaces: A Candidate Elimination Approach to Rule Learning, IJCAI, 1977",
            "Mitchell, Machine Learning, McGraw-Hill, 1997",
        ],
        workedExample:
            "With attributes sky and temperature, two positive examples sunny/warm and sunny/cold force temperature to be ignored and leave sunny/? and ?/?. A negative example rainy/warm removes ?/? because it covers rainy/warm, leaving only sunny/?.",
    },
};

export default module;
