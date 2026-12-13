/**
 * ripper-rule-induction.ts - RIPPER Ordered Rule List Learner
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RIPPER learns a small ordered list of if-then rules for the positive class.
 * Each rule begins empty and grows one condition at a time, always taking the
 * condition with the largest FOIL information gain, until it covers no more
 * negative examples. The rule is then pruned while its precision improves, and
 * the positive examples it covers are removed before the next rule is grown.
 * Whatever is left falls through to the default negative class.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r * d * n * c) for r rules, d features, n examples, c conditions
 *   Space: O(n * d) for the example table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per training example and one column per feature plus label.
 *   - Examples covered by the current rule are shaded; condition columns are
 *     highlighted and covered negatives turn red.
 *   - meta carries the rule list, coverage counts, and training accuracy.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Example {
    features: number[];
    label: number;
}

interface Rule {
    conditions: number[];
    positives: number;
    negatives: number;
}

const DEFAULT_EXAMPLES: Example[] = [
    { features: [1, 1, 0, 0], label: 1 },
    { features: [1, 0, 1, 0], label: 1 },
    { features: [0, 1, 1, 0], label: 1 },
    { features: [1, 1, 0, 1], label: 1 },
    { features: [1, 1, 1, 0], label: 1 },
    { features: [0, 0, 1, 1], label: -1 },
    { features: [0, 1, 0, 0], label: -1 },
    { features: [1, 0, 0, 1], label: -1 },
    { features: [0, 0, 0, 1], label: -1 },
    { features: [0, 1, 1, 1], label: -1 },
];

function makeCells(
    examples: Example[],
    dimensions: number,
    covered: Set<number>,
    conditions: number[],
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    examples.forEach((example, row) => {
        const isCovered = covered.has(row);
        for (let col = 0; col < dimensions; col += 1) {
            let state: EntityState = "idle";
            if (isCovered) {
                state = conditions.includes(col) ? "pivot" : "visited";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: `${example.features[col] ?? 0}`,
                value: example.features[col] ?? 0,
                state,
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, role: "feature", covered: isCovered },
            });
        }
        let labelState: EntityState = "idle";
        if (isCovered) {
            labelState = example.label > 0 ? "sorted" : "error";
        }
        entities.push({
            id: `cell-${row}-${dimensions}`,
            type: "cell",
            label: example.label > 0 ? "+" : "-",
            value: example.label,
            state: labelState,
            x: dimensions,
            y: row,
            width: 0,
            height: 0,
            metadata: { row, col: dimensions, role: "label", covered: isCovered },
        });
    });
    return entities;
}

function countLabel(examples: Example[], indices: Set<number>, label: number): number {
    let count = 0;
    for (const index of indices) {
        if (examples[index]?.label === label) {
            count += 1;
        }
    }
    return count;
}

/** FOIL gain of adding feature f to a rule that already covers `covered`. */
function foilGain(
    examples: Example[],
    covered: Set<number>,
    feature: number,
): { gain: number; next: Set<number> } {
    const positives = countLabel(examples, covered, 1);
    const negatives = covered.size - positives;
    const next = new Set<number>();
    for (const index of covered) {
        if ((examples[index]?.features[feature] ?? 0) === 1) {
            next.add(index);
        }
    }
    const nextPositives = countLabel(examples, next, 1);
    const nextNegatives = next.size - nextPositives;
    if (nextPositives === 0) {
        return { gain: 0, next };
    }
    const before = Math.log2((positives + 1) / (positives + negatives + 2));
    const after = Math.log2((nextPositives + 1) / (nextPositives + nextNegatives + 2));
    return { gain: nextPositives * (after - before), next };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { examples?: Example[] } | null) ?? {};
    const examples =
        Array.isArray(task.examples) && task.examples.length > 0
            ? task.examples.filter(
                  (example) =>
                      example !== null &&
                      Array.isArray(example.features) &&
                      typeof example.label === "number",
              )
            : DEFAULT_EXAMPLES;
    const dimensions = Math.max(1, ...examples.map((example) => example.features.length));
    const allIndices = new Set(examples.map((_example, index) => index));
    const ruleList: Rule[] = [];
    const uncoveredPositives = new Set<number>();
    examples.forEach((example, index) => {
        if (example.label > 0) {
            uncoveredPositives.add(index);
        }
    });
    let step = 0;

    const ruleMeta = () =>
        ruleList.map((rule) => rule.conditions.slice()) as number[][];

    yield {
        stepNumber: step,
        entities: makeCells(examples, dimensions, new Set(), []),
        edges: [],
        description: `Start RIPPER on ${examples.length} examples with ${uncoveredPositives.size} positives to cover.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ruleIndex: 0, conditions: [], positives: countLabel(examples, allIndices, 1), negatives: countLabel(examples, allIndices, -1), rules: ruleMeta(), accuracy: 0 },
    };
    step += 1;

    let ruleIndex = 0;
    while (uncoveredPositives.size > 0 && ruleIndex < 5) {
        let conditions: number[] = [];
        let covered = new Set<number>(examples.map((_example, index) => index));

        yield {
            stepNumber: step,
            entities: makeCells(examples, dimensions, covered, conditions),
            edges: [],
            description: `Rule ${ruleIndex + 1}: ${uncoveredPositives.size} positives are still uncovered, so grow a new rule.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { ruleIndex, conditions: [], positives: countLabel(examples, covered, 1), negatives: covered.size - countLabel(examples, covered, 1), rules: ruleMeta(), accuracy: 0 },
        };
        step += 1;

        while (true) {
            const positives = countLabel(examples, covered, 1);
            const negatives = covered.size - positives;
            if (negatives === 0 || conditions.length >= dimensions) {
                break;
            }
            let bestFeature = -1;
            let bestGain = 0;
            for (let feature = 0; feature < dimensions; feature += 1) {
                if (conditions.includes(feature)) {
                    continue;
                }
                const { gain } = foilGain(examples, covered, feature);
                if (gain > bestGain + 1e-12) {
                    bestGain = gain;
                    bestFeature = feature;
                }
            }
            if (bestFeature < 0) {
                break;
            }
            const { next } = foilGain(examples, covered, bestFeature);
            conditions.push(bestFeature);
            covered = next;
            yield {
                stepNumber: step,
                entities: makeCells(examples, dimensions, covered, conditions),
                edges: [],
                description: `Rule ${ruleIndex + 1}: add feature ${bestFeature + 1} = 1 for FOIL gain ${bestGain.toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: {
                    ruleIndex,
                    conditions: conditions.slice(),
                    positives: countLabel(examples, covered, 1),
                    negatives: covered.size - countLabel(examples, covered, 1),
                    gain: bestGain,
                    rules: ruleMeta(),
                    accuracy: 0,
                },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeCells(examples, dimensions, covered, conditions),
            edges: [],
            description: `Stop growing rule ${ruleIndex + 1}: it now covers ${countLabel(examples, covered, 1)} positives and ${covered.size - countLabel(examples, covered, 1)} negatives.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                ruleIndex,
                conditions: conditions.slice(),
                positives: countLabel(examples, covered, 1),
                negatives: covered.size - countLabel(examples, covered, 1),
                rules: ruleMeta(),
                accuracy: 0,
            },
        };
        step += 1;

        let pruning = true;
        if (conditions.length <= 1) {
            yield {
                stepNumber: step,
                entities: makeCells(examples, dimensions, covered, conditions),
                edges: [],
                description: `Rule ${ruleIndex + 1} has a single condition, so pruning cannot remove anything.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { ruleIndex, conditions: conditions.slice(), positives: countLabel(examples, covered, 1), negatives: covered.size - countLabel(examples, covered, 1), rules: ruleMeta(), accuracy: 0 },
            };
            step += 1;
        }
        while (pruning && conditions.length > 1) {
            pruning = false;
            const currentPositives = countLabel(examples, covered, 1);
            const currentNegatives = covered.size - currentPositives;
            const currentScore =
                (currentPositives - currentNegatives) / Math.max(1, currentPositives + currentNegatives);
            for (let index = 0; index < conditions.length; index += 1) {
                const trialConditions = conditions.filter((_value, position) => position !== index);
                const trialCovered = new Set<number>();
                examples.forEach((example, exampleIndex) => {
                    if (trialConditions.every((feature) => (example.features[feature] ?? 0) === 1)) {
                        trialCovered.add(exampleIndex);
                    }
                });
                const trialPositives = countLabel(examples, trialCovered, 1);
                const trialNegatives = trialCovered.size - trialPositives;
                const trialScore =
                    (trialPositives - trialNegatives) / Math.max(1, trialPositives + trialNegatives);
                yield {
                    stepNumber: step,
                    entities: makeCells(examples, dimensions, trialCovered, trialConditions),
                    edges: [],
                    description: `Try removing feature ${conditions[index]! + 1}: score ${trialScore.toFixed(3)} versus ${currentScore.toFixed(3)}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: {
                        ruleIndex,
                        conditions: trialConditions.slice(),
                        positives: trialPositives,
                        negatives: trialNegatives,
                        rules: ruleMeta(),
                        accuracy: 0,
                    },
                };
                step += 1;
                if (trialScore > currentScore + 1e-12) {
                    conditions = trialConditions;
                    covered = trialCovered;
                    pruning = true;
                    break;
                }
            }
        }

        const positives = countLabel(examples, covered, 1);
        const negatives = covered.size - positives;
        ruleList.push({ conditions: conditions.slice(), positives, negatives });
        for (const index of [...covered]) {
            uncoveredPositives.delete(index);
        }
        yield {
            stepNumber: step,
            entities: makeCells(examples, dimensions, covered, conditions),
            edges: [],
            description: `Append rule ${ruleIndex + 1}: ${conditions.map((feature) => `f${feature + 1}=1`).join(" and ") || "always"} -> positive.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { ruleIndex, conditions: conditions.slice(), positives, negatives, rules: ruleMeta(), accuracy: 0 },
        };
        step += 1;
        ruleIndex += 1;
    }

    const predict = (example: Example): number => {
        for (const rule of ruleList) {
            if (rule.conditions.every((feature) => (example.features[feature] ?? 0) === 1)) {
                return 1;
            }
        }
        return -1;
    };
    const correct = examples.filter((example) => predict(example) === example.label).length;
    const accuracy = correct / Math.max(1, examples.length);

    yield {
        stepNumber: step,
        entities: makeCells(examples, dimensions, new Set(), []),
        edges: [],
        description: `Add the default negative rule for the ${uncoveredPositives.size} remaining positives.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ruleIndex, conditions: [], positives: countLabel(examples, allIndices, 1), negatives: countLabel(examples, allIndices, -1), rules: ruleMeta(), accuracy },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(examples, dimensions, new Set(), []),
        edges: [],
        description: `Done: ${ruleList.length} rules plus a default class reach ${correct} of ${examples.length} training examples (accuracy ${accuracy.toFixed(3)}).`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ruleIndex, conditions: [], positives: countLabel(examples, allIndices, 1), negatives: countLabel(examples, allIndices, -1), rules: ruleMeta(), accuracy, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A decision tree splits the whole space at once, while a rule list describes one small region at a time. RIPPER grows a rule only until it stops catching negatives, prunes it back to its most precise form, deletes the positives it explains, and then starts over. Ordered rules mean the first match wins, so later rules only need to handle what earlier ones missed.",
        invariants: [
            "Every rule in the list has at least one condition and covers at least one positive example.",
            "A rule is added only after the positives it covers are removed from the remaining set.",
            "Prediction uses the first matching rule, and unmatched examples fall to the default negative class.",
        ],
        correctness:
            "Rule growing is a greedy search that maximizes FOIL gain, which measures how much more concentrated the positives become when a condition is added. Pruning removes any condition whose deletion improves the rule's precision score (p - n)/(p + n), so each rule ends at a local precision optimum. Because covered positives are deleted, the loop terminates after at most p rules, and every training positive is either covered by a rule or left for the default class.",
        complexityRationale:
            "Growing one rule evaluates each feature against the covered set, and the covered set shrinks as conditions are added, giving O(d * n * c) per rule in the worst case. At most r rules are learned, and the example table needs O(n * d) space.",
        uses: [
            "Building interpretable classifiers for tabular data",
            "Learning rule lists for credit scoring and medical triage",
            "Teaching rule-based expert systems from examples",
        ],
        references: [
            "Cohen, Fast Effective Rule Induction, ICML, 1995",
            "Fürnkranz, Separate-and-Conquer Rule Learning, Artificial Intelligence Review, 1999",
        ],
        workedExample:
            "On examples with features (f1, f2), suppose the growing rule first adds f1 = 1 because that condition separates more positives from negatives than f2 = 1. If the covered set still contains negatives, f2 = 1 is added next. Pruning then tries dropping f1 and keeps it only if precision falls without it. The covered positives are deleted and the next rule handles the rest.",
    },
    id: "ripper-rule-induction",
    name: "RIPPER Rule Induction",
    category: "ml-ai",
    complexity: { time: "O(r * d * n * c)", space: "O(n * d)" },
    defaultInput: { examples: DEFAULT_EXAMPLES },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the rule list and the uncovered positive examples",
        "while uncovered positives remain",
        "grow a rule by adding the condition with the highest FOIL gain",
        "stop adding conditions once the rule covers no negatives",
        "prune conditions while the rule's precision improves",
        "append the rule and remove the positives it covers",
        "classify whatever is left with the default negative rule",
        "done: report the rule list and its training accuracy",
    ],
};

export default module;
