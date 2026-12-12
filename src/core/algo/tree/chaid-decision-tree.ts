/**
 * chaid-decision-tree.ts – CHAID (Chi-Squared Automatic Interaction Detection)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CHAID grows a multiway decision tree for categorical data. At every node and
 * for every predictor it:
 *
 *   1. builds the category × class contingency table;
 *   2. merges the two most similar categories while their chi-square p-value
 *      is above α_merge, so categories that behave alike collapse;
 *   3. computes the chi-square p-value of the merged table;
 *   4. multiplies it by a Bonferroni factor for the number of merges;
 *   5. picks the predictor with the smallest adjusted p-value and, if it is
 *      below α_split, splits the node into one child per merged group.
 *
 * The result is a tree whose splits are chosen by statistical significance
 * rather than by information gain, and whose children can have more than two
 * branches.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(nodes · predictors · categories^2 · classes · rows)
 *   Space: O(rows + nodes)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being evaluated is YELLOW (comparing).
 *   - Leaves are GREEN (sorted); internal nodes are BLUE (visited).
 *   - The split being created highlights its children in ORANGE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A node stops when it is pure, too small, too deep, or has no predictor
 *     with an adjusted p-value below α_split.
 *   - Merged groups partition the predictor's categories.
 *   - The chi-square p-value uses the survival function of χ² with
 *     (rows − 1)(columns − 1) degrees of freedom.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Input shape: a table of categorical rows plus the target column. */
interface ChaidInput {
    target?: string;
    rows?: Array<Record<string, string>>;
}

type ChaidExtra = Record<string, number | string | boolean | number[] | string[] | string[][]>;

interface ChaidNode {
    id: number;
    parent: number | null;
    rows: Array<Record<string, string>>;
    label: string;
    depth: number;
    isLeaf: boolean;
    predictor?: string;
    pValue?: number;
}

/** log Γ(z) with the Lanczos approximation. */
function logGamma(z: number): number {
    const coefficients = [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
        -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
        1.5056327351493116e-7,
    ];
    if (z < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
    }
    const shifted = z - 1;
    let x = coefficients[0] as number;
    for (let i = 1; i < coefficients.length; i += 1) {
        x += (coefficients[i] as number) / (shifted + i);
    }
    const t = shifted + coefficients.length - 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

/** Regularized upper incomplete gamma Q(a, x) = P(X > x) for Gamma(a). */
function gammaQ(a: number, x: number): number {
    if (x <= 0) {
        return 1;
    }
    if (x < a + 1) {
        let sum = 1 / a;
        let term = sum;
        let denominator = a;
        for (let i = 1; i < 200; i += 1) {
            denominator += 1;
            term *= x / denominator;
            sum += term;
            if (Math.abs(term) < Math.abs(sum) * 1e-14) {
                break;
            }
        }
        const p = sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
        return 1 - p;
    }
    let b = x + 1 - a;
    let c = 1 / 1e-300;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i < 200; i += 1) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b;
        if (Math.abs(d) < 1e-300) {
            d = 1e-300;
        }
        c = b + an / c;
        if (Math.abs(c) < 1e-300) {
            c = 1e-300;
        }
        d = 1 / d;
        const delta = d * c;
        h *= delta;
        if (Math.abs(delta - 1) < 1e-14) {
            break;
        }
    }
    return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

/** Chi-square statistic and p-value of a contingency table. */
function chiSquare(table: number[][]): { statistic: number; df: number; p: number } {
    const rows = table.length;
    const cols = table[0]?.length ?? 0;
    const rowTotals = table.map((row) => row.reduce((a, b) => a + b, 0));
    const colTotals = Array.from({ length: cols }, (_, c) =>
        table.reduce((sum, row) => sum + (row[c] ?? 0), 0),
    );
    const total = rowTotals.reduce((a, b) => a + b, 0);
    if (total === 0) {
        return { statistic: 0, df: 0, p: 1 };
    }
    let statistic = 0;
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const expected = ((rowTotals[r] ?? 0) * (colTotals[c] ?? 0)) / total;
            if (expected > 0) {
                const observed = table[r]?.[c] ?? 0;
                statistic += (observed - expected) ** 2 / expected;
            }
        }
    }
    const df = Math.max(0, (rows - 1) * (cols - 1));
    const p = df === 0 ? 1 : gammaQ(df / 2, statistic / 2);
    return { statistic, df, p };
}

/**
 * The CHAID generator.
 *
 * @param input `{ target, rows }` – every column is a string value.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ChaidInput | null) ?? {};
    const rows = task.rows ?? [
        { outlook: "sunny", humidity: "high", windy: "no", play: "no" },
        { outlook: "sunny", humidity: "high", windy: "yes", play: "no" },
        { outlook: "overcast", humidity: "high", windy: "no", play: "yes" },
        { outlook: "rain", humidity: "high", windy: "no", play: "yes" },
        { outlook: "rain", humidity: "normal", windy: "no", play: "yes" },
        { outlook: "rain", humidity: "normal", windy: "yes", play: "no" },
        { outlook: "overcast", humidity: "normal", windy: "yes", play: "yes" },
        { outlook: "sunny", humidity: "normal", windy: "no", play: "yes" },
    ];
    const target = task.target ?? "play";
    const predictors = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter(
        (key) => key !== target,
    );
    const alphaMerge = 0.05;
    const alphaSplit = 0.05;
    const minRows = 4;
    const maxDepth = 3;

    const nodes: ChaidNode[] = [];
    let counter = 0;
    let step = 0;
    let currentNode = -1;
    const fresh: number[] = [];

    const snap = (description: string, line: number, extra: ChaidExtra = {}): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => ({
            id: `node-${node.id}`,
            type: "node",
            label: node.label,
            value: node.id,
            state:
                node.id === currentNode
                    ? "comparing"
                    : fresh.includes(node.id)
                      ? "active"
                      : node.isLeaf
                        ? "sorted"
                        : "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: node.parent === null ? "root" : `node-${node.parent}` },
        }));
        const edges: VisualEdge[] = nodes
            .filter((node) => node.parent !== null)
            .map((node) => ({
                id: `edge-${node.parent}-${node.id}`,
                sourceId: `node-${node.parent}`,
                targetId: `node-${node.id}`,
                label: "",
                state: fresh.includes(node.id) ? "path" : "idle",
                directed: false,
            }));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                rows: rows.length,
                nodes: nodes.length,
                leaves: nodes.filter((node) => node.isLeaf).length,
                ...extra,
            },
        };
    };

    const root: ChaidNode = {
        id: counter++,
        parent: null,
        rows: [...rows],
        label: `all (${rows.length})`,
        depth: 0,
        isLeaf: false,
    };
    nodes.push(root);
    currentNode = root.id;
    yield snap(`Read ${rows.length} rows with target "${target}".`, 0);
    yield snap("The root node holds every row.", 1);

    const classLabels = (subset: Array<Record<string, string>>): string[] =>
        [...new Set(subset.map((row) => row[target] ?? "?"))].sort();

    function* grow(nodeId: number): Generator<VisualFrame, void, unknown> {
        const node = nodes[nodeId];
        if (!node) {
            return;
        }
        currentNode = node.id;
        fresh.length = 0;
        const subset = node.rows;
        const classes = classLabels(subset);
        const majority = classes
            .map((label) => ({
                label,
                count: subset.filter((row) => row[target] === label).length,
            }))
            .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))[0];

        if (
            subset.length < minRows ||
            classes.length <= 1 ||
            node.depth >= maxDepth ||
            predictors.length === 0
        ) {
            node.isLeaf = true;
            node.label = `${node.label} → ${majority?.label ?? "?"}`;
            yield snap(`Node ${node.id} is a leaf (${majority?.label ?? "?"}).`, 7);
            return;
        }

        // ---- Lines 2-6: score every predictor. ----
        let bestPredictor: string | null = null;
        let bestP = Number.POSITIVE_INFINITY;
        let bestGroups: Array<{ values: string[]; rows: Array<Record<string, string>> }> = [];
        let mergeFrames = 0;

        for (const predictor of predictors) {
            const categories = [...new Set(subset.map((row) => row[predictor] ?? "?"))].sort();
            if (categories.length <= 1) {
                continue;
            }
            let groups = categories.map((value) => {
                const groupRows = subset.filter((row) => (row[predictor] ?? "?") === value);
                return {
                    values: [value],
                    rows: groupRows,
                    counts: classes.map(
                        (label) => groupRows.filter((row) => row[target] === label).length,
                    ),
                };
            });
            yield snap(
                `Build the ${predictor} × ${target} table (${groups.length} categories).`,
                2,
                {
                    predictor,
                    categories: groups.length,
                },
            );

            let merges = 0;
            for (;;) {
                let mergePair: [number, number] | null = null;
                let bestMergeP = -1;
                for (let i = 0; i < groups.length; i += 1) {
                    for (let j = i + 1; j < groups.length; j += 1) {
                        const { p } = chiSquare([groups[i]?.counts ?? [], groups[j]?.counts ?? []]);
                        if (p > bestMergeP) {
                            bestMergeP = p;
                            mergePair = [i, j];
                        }
                    }
                }
                if (mergePair === null || bestMergeP <= alphaMerge) {
                    break;
                }
                const [i, j] = mergePair;
                const left = groups[i];
                const right = groups[j];
                if (!left || !right) {
                    break;
                }
                const merged = {
                    values: [...left.values, ...right.values].sort(),
                    rows: [...left.rows, ...right.rows],
                    counts: left.counts.map((value, c) => value + (right.counts[c] ?? 0)),
                };
                groups = groups.filter((_, k) => k !== i && k !== j);
                groups.splice(i, 0, merged);
                merges += 1;
                if (mergeFrames < 6) {
                    mergeFrames += 1;
                    yield snap(
                        `Merge ${left.values.join("+")} with ${right.values.join("+")} (p = ${bestMergeP.toFixed(3)} > ${alphaMerge}).`,
                        3,
                        { predictor, merges, pValue: bestMergeP },
                    );
                }
            }

            const table = groups.map((group) => group.counts);
            const { p } = chiSquare(table);
            yield snap(`Merging stopped for ${predictor} with ${groups.length} group(s).`, 3, {
                predictor,
                merges,
                groups: groups.length,
            });
            const bonferroni = Math.max(1, categories.length - 1);
            const adjusted = Math.min(1, p * bonferroni);
            yield snap(
                `${predictor}: χ² p = ${p.toFixed(4)}, adjusted = ${adjusted.toFixed(4)} after ${merges} merge(s).`,
                4,
                { predictor, pValue: p, adjusted, merges },
            );
            yield snap(`Bonferroni factor ${bonferroni} applied to ${predictor}.`, 5, {
                predictor,
                adjusted,
            });
            if (adjusted < bestP) {
                bestP = adjusted;
                bestPredictor = predictor;
                bestGroups = groups.map((group) => ({ values: group.values, rows: group.rows }));
            }
        }

        // ---- Line 6: choose the best predictor. ----
        yield snap(
            bestPredictor === null
                ? "No usable predictor."
                : `Best predictor: ${bestPredictor} (adjusted p = ${bestP.toFixed(4)}).`,
            6,
            { chosen: bestPredictor ?? "none", bestP: Number.isFinite(bestP) ? bestP : 1 },
        );

        // ---- Line 7: split or become a leaf. ----
        if (bestPredictor === null || bestP > alphaSplit || bestGroups.length <= 1) {
            node.isLeaf = true;
            node.label = `${node.label} → ${majority?.label ?? "?"}`;
            yield snap(`No significant split – node ${node.id} becomes a leaf.`, 7);
            return;
        }

        node.predictor = bestPredictor;
        node.pValue = bestP;
        node.label = `${node.label} [${bestPredictor}]`;
        for (const group of bestGroups) {
            const child: ChaidNode = {
                id: counter++,
                parent: node.id,
                rows: group.rows,
                label: `${bestPredictor}=${group.values.join("+")} (${group.rows.length})`,
                depth: node.depth + 1,
                isLeaf: false,
            };
            nodes.push(child);
            fresh.push(child.id);
        }
        yield snap(
            `Split node ${node.id} on ${bestPredictor} into ${bestGroups.length} group(s).`,
            7,
            { chosen: bestPredictor, children: bestGroups.length },
        );

        // ---- Line 8: recurse.
        const children = nodes.filter((candidate) => candidate.parent === node.id).map((c) => c.id);
        for (const childId of children) {
            yield snap(`Recurse into child ${childId}.`, 8);
            yield* grow(childId);
        }
    }

    yield* grow(root.id);

    // ---- Line 9: the answer. ----
    currentNode = -1;
    fresh.length = 0;
    yield snap(
        `Done – ${nodes.length} node(s), ${nodes.filter((node) => node.isLeaf).length} leaf/leaves.`,
        9,
        {
            predictors: predictors.length,
            splits: nodes.filter((node) => node.predictor).map((node) => node.predictor as string),
            nodeParents: nodes.map((node) => (node.parent === null ? -1 : node.parent)),
            nodeRows: nodes.map((node) =>
                node.rows
                    .map((row) =>
                        Object.entries(row)
                            .sort(([a], [b]) => a.localeCompare(b))
                            .map(([key, value]) => `${key}=${value}`)
                            .join(","),
                    )
                    .sort(),
            ),
        },
    );
}

/** The CHAID module, registered with the engine. */
const module: AlgorithmModule = {
    id: "chaid-decision-tree",
    name: "CHAID Decision Tree",
    category: "tree",
    complexity: {
        time: "O(nodes · predictors · categories^2 · classes · rows)",
        space: "O(rows + nodes)",
    },
    defaultInput: {
        target: "play",
        rows: [
            { outlook: "sunny", humidity: "high", windy: "no", play: "no" },
            { outlook: "sunny", humidity: "high", windy: "yes", play: "no" },
            { outlook: "overcast", humidity: "high", windy: "no", play: "yes" },
            { outlook: "rain", humidity: "high", windy: "no", play: "yes" },
            { outlook: "rain", humidity: "normal", windy: "no", play: "yes" },
            { outlook: "rain", humidity: "normal", windy: "yes", play: "no" },
            { outlook: "overcast", humidity: "normal", windy: "yes", play: "yes" },
            { outlook: "sunny", humidity: "normal", windy: "no", play: "yes" },
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the table, the target column, and the stopping limits",
        "start with the root node holding every row",
        "for each node and predictor, build its category × class table",
        "merge the two most similar categories while their p-value exceeds α_merge",
        "compute the chi-square p-value of the merged table",
        "adjust it for the number of merges (Bonferroni)",
        "choose the predictor with the smallest adjusted p-value",
        "if it is below α_split, split the node into one child per merged group",
        "recurse on each child",
        "done: report the tree with pure leaves",
    ],
    education: {
        intuition:
            "CHAID asks a simple question at every node: which predictor separates the target classes most significantly? For each predictor it first groups categories that behave almost identically, using a chi-square test to decide when two categories are similar enough to merge. It then scores the grouped table and compares predictors by their Bonferroni-adjusted p-values. The winner becomes the split, and the process repeats inside each child.",
        invariants: [
            "Merged groups always partition the original categories of a predictor.",
            "A node splits only when the best adjusted p-value is at most α_split.",
            "Every child receives a disjoint subset of its parent's rows.",
            "A leaf is pure, smaller than the minimum size, at the depth limit, or has no significant predictor.",
        ],
        correctness:
            "The chi-square statistic measures how far the observed category/class counts are from independence, and its survival function gives the probability of seeing such a value by chance. Merging only categories whose p-value is large keeps the table's essential structure while reducing its degrees of freedom. Because the adjusted p-value is a valid (conservative) significance level under the Bonferroni correction, a split at α_split controls the family-wise error of the search over predictors and merges. The recursion terminates because every child has strictly fewer rows or a larger depth.",
        complexityRationale:
            "At a node with R rows, P predictors, at most C categories, and K classes, one predictor costs O(C^2 · K) chi-square evaluations during merging, each O(C·K), and there are O(R) rows to scan per category. Over the whole tree the row sets shrink, giving the stated product bound. Storage is the table plus one record per node.",
        uses: [
            "Market segmentation and survey analysis",
            "Medical risk stratification with categorical variables",
            "Customer churn and credit scoring",
            "Exploratory analysis when multiway splits are more natural than binary ones",
        ],
        references: [
            "G. V. Kass, An exploratory technique for investigating large quantities of categorical data, Applied Statistics, 1980",
            "L. Rokach and O. Maimon, Data Mining with Decision Trees, World Scientific, 2014",
            "A. Agresti, Categorical Data Analysis, Wiley, 2013",
        ],
        workedExample:
            "The classic play-tennis table has target play and predictors outlook, humidity, and windy. Outlook separates the classes most strongly: overcast is always yes, sunny is mostly no, and rain is mixed. CHAID merges no outlook categories at first because their tables differ significantly, splits on outlook, and then re-tests humidity and windy inside the sunny and rain children, where small pure leaves appear.",
    },
};

export default module;
