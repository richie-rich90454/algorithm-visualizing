/**
 * mini-bucket-elimination.ts – Mini-Bucket Elimination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Variable elimination computes the exact minimum cost of a factor graph by
 * eliminating one variable at a time: combine every factor that mentions the
 * variable, minimize it out, and pass the result onward. The intermediate
 * factors can grow exponentially with the induced width.
 *
 * Mini-bucket elimination caps that growth. Factors in a bucket are grouped
 * into mini-buckets whose combined scope stays within a bound, and each
 * mini-bucket is minimized separately. Splitting a group can only lose
 * constraints, so the final constant is a lower bound on the true minimum.
 * Larger bounds give tighter bounds and, when the bound covers the induced
 * width, the exact answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 2^(iBound+1) * f) for n variables and f factors
 *   Space: O(2^(iBound+1)) per working factor
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The variable being eliminated is YELLOW (comparing).
 *   - Variables already eliminated are GREEN (sorted).
 *   - Variables touched by the current mini-bucket are PINK (highlight).
 *   - Remaining variables stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The reported value never exceeds the true minimum, for any i-bound.
 *   - With a bound at least the induced width the answer is exact.
 *   - Every assignment keeps the same total cost; only the factor split
 *     changes what is minimized together.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Factor {
    scope: number[];
    table: number[];
}

const DEFAULT_INPUT = {
    variables: 4,
    iBound: 1,
    factors: [
        { scope: [0], table: [1, 4] },
        { scope: [0, 1], table: [0, 3, 2, 5] },
        { scope: [1, 2], table: [1, 0, 4, 2] },
        { scope: [0, 2], table: [2, 5, 1, 0] },
        { scope: [2, 3], table: [2, 5, 1, 0] },
    ],
};

function unionScope(factors: Factor[]): number[] {
    const seen = new Set<number>();
    for (const factor of factors) for (const variable of factor.scope) seen.add(variable);
    return [...seen].sort((a, b) => a - b);
}

function projectIndex(assignment: number, union: number[], scope: number[]): number {
    let index = 0;
    for (let bit = 0; bit < scope.length; bit += 1) {
        const position = union.indexOf(scope[bit] as number);
        index |= ((assignment >> position) & 1) << bit;
    }
    return index;
}

function combine(factors: Factor[]): Factor {
    const scope = unionScope(factors);
    const table = new Array<number>(1 << scope.length).fill(0);
    for (let assignment = 0; assignment < table.length; assignment += 1) {
        let total = 0;
        for (const factor of factors) {
            total += factor.table[projectIndex(assignment, scope, factor.scope)] ?? 0;
        }
        table[assignment] = total;
    }
    return { scope, table };
}

function minimizeOver(factors: Factor[], variable: number): Factor {
    const combined = combine(factors);
    const rest = combined.scope.filter((entry) => entry !== variable);
    const table = new Array<number>(1 << rest.length).fill(Infinity);
    for (let assignment = 0; assignment < combined.table.length; assignment += 1) {
        const index = projectIndex(assignment, combined.scope, rest);
        table[index] = Math.min(table[index] as number, combined.table[assignment] as number);
    }
    return { scope: rest, table };
}

function variableBars(states: Map<number, EntityState>, variables: number): VisualEntity[] {
    return Array.from({ length: variables }, (_, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `x${index}`,
        value: index,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            variables?: number;
            iBound?: number;
            factors?: Array<{ scope?: number[]; table?: number[] }>;
        } | null) ?? {};
    const variables =
        typeof task.variables === "number" && Number.isFinite(task.variables)
            ? Math.max(1, Math.min(8, Math.floor(task.variables)))
            : DEFAULT_INPUT.variables;
    const iBound =
        typeof task.iBound === "number" && Number.isFinite(task.iBound)
            ? Math.max(0, Math.min(variables, Math.floor(task.iBound)))
            : DEFAULT_INPUT.iBound;
    const rawFactors = Array.isArray(task.factors) ? task.factors : DEFAULT_INPUT.factors;
    const factors: Factor[] = [];
    for (const raw of rawFactors) {
        if (!raw || !Array.isArray(raw.scope) || !Array.isArray(raw.table)) continue;
        const scope = raw.scope.filter(
            (variable): variable is number =>
                Number.isInteger(variable) && variable >= 0 && variable < variables,
        );
        if (new Set(scope).size !== scope.length) continue;
        if (raw.table.length !== 1 << scope.length) continue;
        if (!raw.table.every((value) => typeof value === "number" && Number.isFinite(value)))
            continue;
        factors.push({ scope: [...scope], table: [...raw.table] });
    }

    const buckets: Factor[][] = Array.from({ length: variables + 1 }, () => []);
    const constants: number[] = [];
    let step = 0;
    const lowerBound = (): number => constants.reduce((total, value) => total + value, 0);

    yield {
        stepNumber: step,
        entities: variableBars(new Map(), variables),
        edges: [],
        description: `Mini-bucket bound with i-bound ${iBound} over ${variables} variables.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { variables, iBound, factors: factors.length, lowerBound: lowerBound() },
    };
    step += 1;

    for (let index = 0; index < factors.length; index += 1) {
        const factor = factors[index] as Factor;
        if (factor.scope.length === 0) {
            constants.push(factor.table[0] as number);
        } else {
            const bucket = Math.min(...factor.scope);
            (buckets[bucket] as Factor[]).push(factor);
        }
        yield {
            stepNumber: step,
            entities: variableBars(new Map(), variables),
            edges: [],
            description:
                factor.scope.length === 0
                    ? `Constant factor ${factor.table[0]} added to the bound.`
                    : `Factor on {${factor.scope.map((v) => `x${v}`).join(", ")}} goes to bucket ${Math.min(...factor.scope)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { factorIndex: index, lowerBound: lowerBound() },
        };
        step += 1;
    }

    for (let variable = 0; variable < variables; variable += 1) {
        const states = new Map<number, EntityState>();
        for (let index = 0; index < variable; index += 1) states.set(index, "sorted");
        states.set(variable, "comparing");
        yield {
            stepNumber: step,
            entities: variableBars(states, variables),
            edges: [],
            description: `Eliminating x${variable} from bucket ${variable}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { bucket: variable, lowerBound: lowerBound() },
        };
        step += 1;

        const bucket = buckets[variable] as Factor[];
        const groups: Factor[][] = [];
        let current: Factor[] = [];
        for (const factor of bucket) {
            if (current.length === 0) {
                current = [factor];
                continue;
            }
            const scope = unionScope([...current, factor]).filter((entry) => entry !== variable);
            if (scope.length <= iBound) {
                current.push(factor);
            } else {
                groups.push(current);
                current = [factor];
            }
        }
        if (current.length > 0) groups.push(current);

        yield {
            stepNumber: step,
            entities: variableBars(states, variables),
            edges: [],
            description: `Bucket ${variable} split into ${groups.length} mini-bucket${groups.length === 1 ? "" : "s"}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { bucket: variable, groups: groups.length, lowerBound: lowerBound() },
        };
        step += 1;

        for (const group of groups) {
            const groupScope = unionScope(group);
            const highlighted = new Map<number, EntityState>(states);
            for (const entry of groupScope) highlighted.set(entry, "highlight");
            highlighted.set(variable, "comparing");
            yield {
                stepNumber: step,
                entities: variableBars(highlighted, variables),
                edges: [],
                description: `Minimize x${variable} over {${groupScope.map((v) => `x${v}`).join(", ")}}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { bucket: variable, groupScope: [...groupScope], lowerBound: lowerBound() },
            };
            step += 1;

            const reduced = minimizeOver(group, variable);
            if (reduced.scope.length === 0) {
                constants.push(reduced.table[0] as number);
                yield {
                    stepNumber: step,
                    entities: variableBars(states, variables),
                    edges: [],
                    description: `Mini-bucket produced the constant ${reduced.table[0]}; bound is now ${lowerBound()}.`,
                    codeLineNumber: 6,
                    layout: "array",
                    meta: { bucket: variable, lowerBound: lowerBound() },
                };
                step += 1;
            } else {
                const destination = Math.min(...reduced.scope);
                (buckets[destination] as Factor[]).push(reduced);
                yield {
                    stepNumber: step,
                    entities: variableBars(
                        new Map<number, EntityState>([[destination, "visited"]]),
                        variables,
                    ),
                    edges: [],
                    description: `New factor on {${reduced.scope.map((v) => `x${v}`).join(", ")}} moves to bucket ${destination}.`,
                    codeLineNumber: 5,
                    layout: "array",
                    meta: { bucket: variable, destination, lowerBound: lowerBound() },
                };
                step += 1;
            }
        }
        buckets[variable] = [];
    }

    yield {
        stepNumber: step,
        entities: variableBars(
            new Map<number, EntityState>(
                Array.from({ length: variables }, (_, index) => [index, "sorted"]),
            ),
            variables,
        ),
        edges: [],
        description: `Done: the mini-bucket lower bound is ${lowerBound()}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { variables, iBound, lowerBound: lowerBound() },
    };
}

const module: AlgorithmModule = {
    id: "mini-bucket-elimination",
    name: "Mini-Bucket Elimination",
    category: "searching",
    complexity: { time: "O(n * 2^(iBound+1) * f)", space: "O(2^(iBound+1))" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the factors and the mini-bucket bound",
        "place each factor in the bucket of its earliest variable",
        "for each variable in order, take its bucket",
        "group the factors into mini-buckets with at most iBound remaining variables",
        "within each mini-bucket, minimize over the variable for every assignment of the rest",
        "send the resulting factor to the next variable it mentions",
        "add any constant result to the lower bound",
        "done: report the lower bound",
    ],
    education: {
        intuition:
            "Exact variable elimination can blow up because combining all factors around a variable creates a huge table. Mini-bucket elimination trades exactness for size: split those factors into small groups, minimize each group separately, and pass the smaller results along. Because a split ignores the interaction between groups, the final value can only underestimate the true minimum, which makes it a safe lower bound.",
        invariants: [
            "Every original factor is either in a bucket or has been folded into a constant.",
            "The sum of constants never exceeds the minimum cost of any full assignment.",
            "Factors in bucket v all mention v and no variable smaller than v.",
        ],
        correctness:
            "For any group of factors G, the minimum of their sum over all variables equals the minimum over the remaining variables of the factor produced by minimizing out v. Splitting a bucket into groups gives sum of group minima, which is at most the minimum of the combined sum because minimizing separately can only relax constraints. Summing these bounds over all groups and buckets therefore yields a value no larger than the true minimum.",
        complexityRationale:
            "A mini-bucket touches at most iBound plus one variables after eliminating v, so its combined table has at most 2^(iBound+1) entries. Across n variables and f factors this gives the stated time and per-factor space.",
        uses: [
            "Approximate inference in Bayesian networks",
            "Lower bounds for weighted constraint satisfaction",
            "Planning heuristics built from relaxed factor graphs",
        ],
        references: [
            "Dechter and Rish, Mini-Buckets: A General Scheme for Bounded Inference, Journal of the ACM, 2003",
            "Dechter, Constraint Processing, Morgan Kaufmann, 2003",
        ],
        workedExample:
            "Three binary variables with pairwise costs form a triangle. With an i-bound of 1 the factors around x0 are split, so the bound can be strictly below the true minimum. Raising the i-bound to 2 keeps them together and recovers the exact minimum.",
    },
};

export default module;
