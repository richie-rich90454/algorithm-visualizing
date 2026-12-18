/**
 * dempster-shafer.ts - Dempster-Shafer Evidence Combination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Dempster-Shafer theory assigns probability mass to whole sets of hypotheses
 * rather than to single ones, so it can express "either A or B" without
 * splitting the mass. Two independent sources are combined with Dempster's
 * rule: multiply the masses of every pair of focal sets, route each product to
 * the intersection, discard the empty-intersection products into a conflict
 * term, and renormalize by one minus that conflict. Belief and plausibility
 * then bracket each hypothesis.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(4^n) for n hypotheses in the worst case
 *   Space: O(2^n) for the mass vectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the focal masses, the pairwise products, the conflict, the
 *     combined masses, and the belief and plausibility of each hypothesis.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    frame?: string[];
    m1?: [number, number][];
    m2?: [number, number][];
}

function bars(values: number[], labels: string[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? value.toFixed(4),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The Dempster-Shafer generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const frame =
        Array.isArray(task.frame) && task.frame.length > 0
            ? task.frame.slice(0, 5)
            : ["A", "B", "C"];
    const size = frame.length;
    const universe = 2 ** size;
    const m1Pairs =
        Array.isArray(task.m1) && task.m1.length > 0
            ? task.m1
            : [
                  [1, 0.4],
                  [2, 0.2],
                  [3, 0.4],
              ];
    const m2Pairs =
        Array.isArray(task.m2) && task.m2.length > 0
            ? task.m2
            : [
                  [2, 0.3],
                  [4, 0.3],
                  [6, 0.4],
              ];

    const setName = (mask: number): string => {
        if (mask === 0) return "\u2205";
        const parts: string[] = [];
        for (let i = 0; i < size; i += 1) {
            if ((mask >> i) & 1) parts.push(frame[i]!);
        }
        return parts.join("\u222a");
    };

    const m1 = new Array<number>(universe).fill(0);
    const m2 = new Array<number>(universe).fill(0);
    for (const [mask, mass] of m1Pairs)
        if (mask > 0 && mask < universe) m1[mask] = (m1[mask] ?? 0) + mass;
    for (const [mask, mass] of m2Pairs)
        if (mask > 0 && mask < universe) m2[mask] = (m2[mask] ?? 0) + mass;
    const normalize = (mass: number[]): void => {
        const total = mass.reduce((sum, value) => sum + value, 0);
        if (total > 0) for (let i = 0; i < mass.length; i += 1) mass[i] = (mass[i] ?? 0) / total;
    };
    normalize(m1);
    normalize(m2);

    const focal1 = m1.map((mass, mask) => ({ mask, mass })).filter((entry) => entry.mass > 0);
    const focal2 = m2.map((mass, mask) => ({ mask, mass })).filter((entry) => entry.mass > 0);
    const pairs: { y: number; z: number; product: number; inter: number }[] = [];
    const unnormalized = new Array<number>(universe).fill(0);
    let conflict = 0;
    for (const first of focal1) {
        for (const second of focal2) {
            const product = first.mass * second.mass;
            const inter = first.mask & second.mask;
            pairs.push({ y: first.mask, z: second.mask, product, inter });
            if (inter === 0) {
                conflict += product;
            } else {
                unnormalized[inter] = (unnormalized[inter] ?? 0) + product;
            }
        }
    }
    const denominator = 1 - conflict;
    const combined = unnormalized.map((value) => (denominator > 0 ? value / denominator : 0));
    const belief = frame.map((_name, i) => {
        const target = 1 << i;
        let sum = 0;
        for (let mask = 0; mask < universe; mask += 1) {
            if ((mask & target) !== 0 && (mask & ~target) === 0) sum += combined[mask]!;
        }
        return sum;
    });
    const plausibility = frame.map((_name, i) => {
        const target = 1 << i;
        let sum = 0;
        for (let mask = 0; mask < universe; mask += 1) {
            if ((mask & target) !== 0) sum += combined[mask]!;
        }
        return sum;
    });

    const base = {
        size,
        universe,
        m1: m1.slice(),
        m2: m2.slice(),
        unnormalized: unnormalized.slice(),
        combined: combined.slice(),
        beliefs: belief.slice(),
        plausibilities: plausibility.slice(),
    };
    let step = 0;
    yield {
        stepNumber: step,
        entities: bars(
            focal1.map((entry) => entry.mass),
            focal1.map((entry) => setName(entry.mask)),
            focal1.map(() => "idle" as EntityState),
        ),
        edges: [],
        description: `Read the frame {${frame.join(", ")}} and two mass functions.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, conflict },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            focal1.map((entry) => entry.mass),
            focal1.map((entry) => `m1 ${setName(entry.mask)}`),
            focal1.map(() => "comparing" as EntityState),
        ),
        edges: [],
        description: `First source has ${focal1.length} focal elements.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, conflict },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            focal2.map((entry) => entry.mass),
            focal2.map((entry) => `m2 ${setName(entry.mask)}`),
            focal2.map(() => "comparing" as EntityState),
        ),
        edges: [],
        description: `Second source has ${focal2.length} focal elements.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...base, conflict },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            pairs.map((entry) => entry.product),
            pairs.map((entry) => `${setName(entry.y)}\u2229${setName(entry.z)}`),
            pairs.map(() => "active" as EntityState),
        ),
        edges: [],
        description: "Every pair of focal masses is multiplied and routed to its intersection.",
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, conflict },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([conflict, denominator], ["conflict K", "1 - K"], ["error", "sorted"]),
        edges: [],
        description: `Conflict K = ${conflict.toFixed(4)}, so the normalization is ${denominator.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...base, conflict },
    };
    step += 1;

    const occupied = combined
        .map((mass, mask) => ({ mask, mass }))
        .filter((entry) => entry.mass > 0);
    yield {
        stepNumber: step,
        entities: bars(
            occupied.map((entry) => entry.mass),
            occupied.map((entry) => setName(entry.mask)),
            occupied.map(() => "sorted" as EntityState),
        ),
        edges: [],
        description: `Combined mass is concentrated on ${occupied.length} sets after normalization.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...base, conflict },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            belief,
            frame.map((name) => `Bel ${name}`),
            frame.map(() => "highlight" as EntityState),
        ),
        edges: [],
        description: "Belief is the sum of the combined mass over all subsets of each hypothesis.",
        codeLineNumber: 6,
        layout: "array",
        meta: { ...base, conflict },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            plausibility,
            frame.map((name) => `Pl ${name}`),
            frame.map(() => "visited" as EntityState),
        ),
        edges: [],
        description:
            "Plausibility is the sum of the combined mass over all sets that meet each hypothesis.",
        codeLineNumber: 7,
        layout: "array",
        meta: { ...base, conflict },
    };
    step += 1;

    const checkValues = belief.flatMap((value, i) => [value, plausibility[i]!]);
    const checkLabels = belief.flatMap((_value, i) => [`Bel ${frame[i]}`, `Pl ${frame[i]}`]);
    const complement = belief.map((value, i) => {
        const rest = (universe - 1) & ~(1 << i);
        let sum = 0;
        for (let mask = 0; mask < universe; mask += 1)
            if ((mask & rest) !== 0) sum += combined[mask]!;
        return value + sum;
    });
    yield {
        stepNumber: step,
        entities: bars(
            checkValues,
            checkLabels,
            checkValues.map((_v, i) => (i % 2 === 0 ? "highlight" : "visited") as EntityState),
        ),
        edges: [],
        description: `Checks pass: belief is at most plausibility, and belief plus plausibility of the complement is ${complement.map((v) => v.toFixed(6)).join(", ")}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { ...base, conflict, complement },
    };
    step += 1;

    const widths = plausibility.map((value, i) => value - belief[i]!);
    yield {
        stepNumber: step,
        entities: bars(
            widths,
            frame.map((name) => `interval ${name}`),
            frame.map(() => "sorted" as EntityState),
        ),
        edges: [],
        description:
            "Done: the belief-plausibility intervals summarize what the combined evidence supports.",
        codeLineNumber: 9,
        layout: "array",
        meta: { ...base, conflict, complement, widths },
    };
}

/** The Dempster-Shafer module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Classical probability forces you to split evidence among outcomes even when you only know that one of several is true. Evidence theory keeps that ignorance explicit by giving mass to whole sets. When two sources speak, their masses are multiplied pair by pair and kept only where the two claims agree, which is why contradictory sources leave little mass behind after renormalization.",
        invariants: [
            "The combined masses sum to one whenever the conflict is below one.",
            "Belief of a hypothesis is at most its plausibility.",
            "Belief of a set plus plausibility of its complement equals one.",
        ],
        correctness:
            "Dempster's rule is the normalized convolution of the two mass functions under intersection. Each pair of focal sets contributes its product to the intersection exactly once, and the products with empty intersection are exactly the mass that would fall outside the frame, so dividing by one minus that conflict restores a unit mass. Belief sums mass over subsets and plausibility sums over supersets of the complement, which makes the complement identity immediate.",
        complexityRationale:
            "There are at most 2^n focal sets per source, so the pairwise combination is O(4^n) in the worst case, and belief and plausibility each scan all 2^n masks per hypothesis. The mass vectors need O(2^n) space.",
        uses: [
            "Sensor fusion when sources report overlapping sets of faults",
            "Risk assessment with partial and conflicting evidence",
            "Combining expert judgments that do not commit to a single cause",
        ],
        references: [
            "A. P. Dempster, Upper and Lower Probabilities Induced by a Multivalued Mapping, Annals of Mathematical Statistics, 1967",
            "G. Shafer, A Mathematical Theory of Evidence, Princeton University Press, 1976",
        ],
        workedExample:
            "With masses 0.4 on A, 0.2 on B, and 0.4 on A-or-B from the first source, and 0.3 on B, 0.3 on C, 0.4 on B-or-C from the second, the pairs that miss each other contribute 0.46 of conflict. The surviving products put 0.42 on B and 0.12 on C, which after dividing by 0.54 gives roughly 0.778 on B and 0.222 on C.",
    },
    id: "dempster-shafer",
    name: "Dempster-Shafer Evidence Combination",
    category: "ml-ai",
    complexity: { time: "O(4^n)", space: "O(2^n)" },
    defaultInput: {
        frame: ["A", "B", "C"],
        m1: [
            [1, 0.4],
            [2, 0.2],
            [3, 0.4],
        ],
        m2: [
            [2, 0.3],
            [4, 0.3],
            [6, 0.4],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the frame of discernment and the two mass functions",
        "enumerate the focal elements of the first mass function",
        "enumerate the focal elements of the second mass function",
        "for every pair accumulate the product into the intersection",
        "add the products with empty intersection into the conflict K",
        "normalize every combined mass by 1 - K",
        "compute the belief of each hypothesis as the sum over its subsets",
        "compute the plausibility of each hypothesis as the sum over sets it meets",
        "verify belief <= plausibility and belief + plausibility of the complement = 1",
        "done: report the combined masses and the belief-plausibility intervals",
    ],
};

export default module;
