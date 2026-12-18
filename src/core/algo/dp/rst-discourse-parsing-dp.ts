/**
 * rst-discourse-parsing-dp.ts - Rhetorical Structure Theory parsing by span DP.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RST represents a document as a binary tree over contiguous elementary
 * discourse units (EDUs). Each internal node names a relation (Contrast,
 * Cause, Elaboration, ...) and a nucleus-satellite orientation. Given a
 * deterministic coherence score for every possible split, the best tree is a
 * classic interval DP:
 *
 *   best[i][j] = max over k in [i, j-1] and orientations of
 *                best[i][k] + best[k+1][j] + splitScore(i, k, j).
 *
 * The split score rewards discourse cues in the satellite, shared content
 * words, and balanced spans. The table is filled by increasing span length so
 * both children are final before the parent is scored. Stored splits rebuild
 * the tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) over n EDUs
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are span starts i and columns are span ends j.
 *   - The span being solved is YELLOW (comparing), its children are BLUE
 *     (active), and a new best is PINK (highlight).
 *   - The final tree spans are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Leaves are EDUs; every internal span is split into two nonempty parts.
 *   - The tree is binary and covers the document in order, with no crossing.
 *   - Ties keep the first split in increasing k order, so output is stable.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    edus?: string[];
}

interface Marks {
    span?: Map<string, EntityState>;
}

interface Split {
    shared: number;
    balance: number;
    orientation: "NS" | "SN";
    relation: string;
    bonus: number;
    total: number;
}

const STOP = new Set([
    "a",
    "an",
    "the",
    "of",
    "to",
    "and",
    "or",
    "in",
    "on",
    "at",
    "for",
    "from",
    "with",
    "by",
    "as",
    "is",
    "are",
    "was",
    "were",
    "be",
    "been",
    "had",
    "has",
    "have",
    "it",
    "its",
    "this",
    "that",
    "these",
    "those",
    "no",
    "not",
    "so",
]);

function words(text: string): string[] {
    return text.toLowerCase().match(/[a-z]+/g) ?? [];
}

/**
 * Deterministic RST split score.
 *
 * @param edus The EDU texts.
 * @param i Left span start.
 * @param k Split point: left is i..k, right is k+1..j.
 * @param j Right span end.
 * @returns Cohesion, balance, orientation, relation, and total.
 */
function splitScore(edus: string[], i: number, k: number, j: number): Split {
    const leftText = edus.slice(i, k + 1).join(" ");
    const rightText = edus.slice(k + 1, j + 1).join(" ");
    const leftWords = words(leftText);
    const rightWords = words(rightText);
    const leftSet = new Set(leftWords.filter((w) => !STOP.has(w)));
    const rightSet = new Set(rightWords.filter((w) => !STOP.has(w)));
    let shared = 0;
    for (const w of leftSet) {
        if (rightSet.has(w)) {
            shared += 1;
        }
    }
    const balance = Math.abs(leftWords.length - rightWords.length) * 0.25;
    const orientation: "NS" | "SN" = leftWords.length >= rightWords.length ? "NS" : "SN";

    const lowerRight = rightText.toLowerCase();
    const lowerLeft = leftText.toLowerCase();
    let relation = "Background";
    let bonus = 2;
    if (/\b(but|however|although|yet|though)\b/.test(lowerRight)) {
        relation = "Contrast";
        bonus = 4;
    } else if (/\b(so|therefore|thus|because|hence)\b/.test(lowerRight)) {
        relation = "Cause";
        bonus = 4;
    } else if (/\bfor example\b|\bsuch as\b/.test(lowerRight)) {
        relation = "Example";
        bonus = 3;
    } else if (/\bbecause\b/.test(lowerLeft)) {
        relation = "Explanation";
        bonus = 3;
    } else if (rightWords.length > leftWords.length * 1.5) {
        relation = "Elaboration";
        bonus = 2;
    }

    const total = bonus + shared - balance;
    return { shared, balance, orientation, relation, bonus, total };
}

function fmt(value: number): string {
    return Number.isFinite(value) ? value.toFixed(2) : ".";
}

/**
 * Build the span table as a grid.
 *
 * @param best Best score per span.
 * @param n Number of EDUs.
 * @param marks Optional state overrides.
 * @returns Cell entities carrying row/col metadata.
 */
function makeEntities(best: number[][], n: number, marks: Marks = {}): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            const value = j >= i ? best[i]?.[j] : undefined;
            const present = value !== undefined && Number.isFinite(value);
            entities.push({
                id: `span-${i}-${j}`,
                type: "cell",
                label: present ? fmt(value) : ".",
                value: present ? value : ".",
                state: marks.span?.get(`${i},${j}`) ?? (present ? "visited" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, kind: "span" },
            });
        }
    }
    return entities;
}

/**
 * The RST parsing generator.
 *
 * @param input `{ edus }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const edus = (
        task.edus ?? [
            "The storm hit the coast at dawn.",
            "Winds tore roofs from houses.",
            "But residents had been evacuated.",
            "So no lives were lost.",
        ]
    )
        .slice(0, 6)
        .map((text) => String(text).slice(0, 200));
    const n = edus.length;

    const best: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-Infinity));
    const split: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
    const relation: string[][] = Array.from({ length: n }, () => new Array<string>(n).fill(""));
    const orientation: string[][] = Array.from({ length: n }, () => new Array<string>(n).fill(""));

    const rows = Math.max(1, n);
    const cols = Math.max(1, n);

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Marks = {},
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(best, n, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { rows, cols, edus: n, ...meta },
    });

    yield frame(
        0,
        `${n} EDU(s); best[i][j] will hold the best RST score for span i..j.`,
        {},
        {
            answer: n <= 1 ? 0 : -1,
        },
    );

    if (n === 0) {
        yield frame(9, "No EDUs: the empty discourse tree scores 0.", {}, { answer: 0, tree: "" });
        return;
    }

    for (let i = 0; i < n; i += 1) {
        best[i]![i] = 0;
    }
    yield frame(
        1,
        "Base: every single EDU is a leaf with score 0.",
        {
            span: new Map<string, EntityState>(
                Array.from(
                    { length: n },
                    (_, i) => [`${i},${i}`, "highlight"] as [string, EntityState],
                ),
            ),
        },
        { length: 1 },
    );

    for (let length = 2; length <= n; length += 1) {
        yield frame(2, `Span length ${length}: solve every span of this size.`, {}, { length });

        for (let i = 0; i + length - 1 < n; i += 1) {
            const j = i + length - 1;
            yield frame(
                3,
                `Span ${i}..${j}: try every split between the two ends.`,
                {
                    span: new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                },
                { start: i, end: j },
            );

            for (let k = i; k < j; k += 1) {
                yield frame(
                    3,
                    `Split at ${k}: left ${i}..${k}, right ${k + 1}..${j}.`,
                    {
                        span: new Map<string, EntityState>([
                            [`${i},${j}`, "comparing"],
                            [`${i},${k}`, "active"],
                            [`${k + 1},${j}`, "active"],
                        ]),
                    },
                    { start: i, split: k, end: j },
                );

                const score = splitScore(edus, i, k, j);
                yield frame(
                    4,
                    `Shared content words ${score.shared}; length imbalance penalty ${score.balance.toFixed(2)}.`,
                    {
                        span: new Map<string, EntityState>([
                            [`${i},${k}`, "active"],
                            [`${k + 1},${j}`, "active"],
                        ]),
                    },
                    { start: i, split: k, end: j, shared: score.shared, balance: score.balance },
                );

                yield frame(
                    6,
                    `Orientation ${score.orientation}: the ${score.orientation === "NS" ? "left" : "right"} span is the nucleus.`,
                    {
                        span: new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                    },
                    { start: i, split: k, end: j, orientation: score.orientation },
                );

                yield frame(
                    7,
                    `Relation ${score.relation}: cue bonus ${score.bonus}.`,
                    {
                        span: new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                    },
                    { start: i, split: k, end: j, relation: score.relation, bonus: score.bonus },
                );

                const left = best[i]?.[k] ?? -Infinity;
                const right = best[k + 1]?.[j] ?? -Infinity;
                if (!Number.isFinite(left) || !Number.isFinite(right)) {
                    continue;
                }
                const candidate = left + right + score.total;
                yield frame(
                    8,
                    `Candidate ${left.toFixed(2)} + ${right.toFixed(2)} + ${score.total.toFixed(2)} = ${candidate.toFixed(2)}.`,
                    {
                        span: new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                    },
                    { start: i, split: k, end: j, candidate },
                );

                const previous = best[i]?.[j] ?? -Infinity;
                if (candidate > previous) {
                    best[i]![j] = candidate;
                    split[i]![j] = k;
                    relation[i]![j] = score.relation;
                    orientation[i]![j] = score.orientation;
                    yield frame(
                        5,
                        `best[${i}][${j}] improves from ${fmt(previous)} to ${candidate.toFixed(2)} at split ${k}.`,
                        {
                            span: new Map<string, EntityState>([[`${i},${j}`, "highlight"]]),
                        },
                        { start: i, split: k, end: j, best: candidate },
                    );
                }
            }
        }
    }

    const treeMarks = new Map<string, EntityState>();
    const render = (i: number, j: number): string => {
        treeMarks.set(`${i},${j}`, "sorted");
        if (i === j) {
            return `E${i}`;
        }
        const k = split[i]?.[j] ?? -1;
        if (k < 0) {
            return `E${i}..E${j}`;
        }
        const rel = relation[i]?.[j] || "Background";
        const ori = orientation[i]?.[j] || "NS";
        return `(${rel}/${ori} ${render(i, k)} ${render(k + 1, j)})`;
    };
    const tree = render(0, n - 1);
    const answer = best[0]?.[n - 1] ?? -Infinity;

    yield frame(
        9,
        Number.isFinite(answer)
            ? `Best RST tree scores ${answer.toFixed(2)}: ${tree}.`
            : "No RST tree could be scored.",
        { span: treeMarks },
        { answer: Number.isFinite(answer) ? answer : -1, tree },
    );
}

const module: AlgorithmModule = {
    id: "rst-discourse-parsing-dp",
    name: "RST Discourse Parsing (Span DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n³)", space: "O(n²)" },
    defaultInput: {
        edus: [
            "The storm hit the coast at dawn.",
            "Winds tore roofs from houses.",
            "But residents had been evacuated.",
            "So no lives were lost.",
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up best[i][j] <- -infinity for every span and best[i][i] <- 0",
        "best[i][j] is the maximum score of an RST tree over EDUs i..j",
        "for span length from 2 to n: consider every start i and end j = i + length - 1",
        "try every split k between i and j-1: left <- i..k, right <- k+1..j",
        "cohesion <- shared content words between left and right; balance <- |left size - right size|",
        "if candidate > best[i][j]: store it with split k, orientation, and relation",
        "choose orientation: NS if the left span is at least as long, otherwise SN",
        "relation <- the discourse cue that matches the right span, else Elaboration or Background",
        "candidate <- best[i][k] + best[k+1][j] + cue bonus + cohesion - balance penalty",
        "answer <- best[0][n-1]; rebuild the tree by following the stored splits",
    ],
    education: {
        intuition:
            "RST explains how clauses and sentences support one another: a nucleus carries the main claim and a satellite elaborates, contrasts, or justifies it. The tree is binary and respects the order of the text, so the best tree over a span can be assembled from the best trees over its two halves. The DP scores every split and keeps the winner, exactly like matrix-chain multiplication but with discourse relations as the payoff.",
        invariants: [
            "best[i][i] = 0 for every EDU leaf.",
            "best[i][j] is the maximum total split score over all binary trees covering i..j.",
            "Each split has a stored relation and orientation chosen deterministically from the two spans.",
            "Spans are solved by increasing length, so both children of a split are final.",
        ],
        correctness:
            "Every binary RST tree over i..j has a root split k into i..k and k+1..j. Its score is the sum of the two subtree scores plus the split score. The DP tries every k and takes the maximum, and by induction the child scores are optimal, so the stored value is optimal for the span. The base case is a leaf. Following stored splits reconstructs the tree that attains the value.",
        complexityRationale:
            "There are O(n^2) spans and each tries O(n) splits, so the time is O(n^3). The best, split, relation, and orientation tables each hold O(n^2) entries, and every frame copies the displayed score table.",
        uses: [
            "Discourse-aware summarization",
            "Argument mining and essay scoring",
            "Document structure visualization",
            "Coherence evaluation for generated text",
        ],
        references: [
            "Mann, W. C. and Thompson, S. A., 'Rhetorical Structure Theory: Toward a functional theory of text organization', Text 8(3), 1988",
            "Carlson, L., Marcu, D., and Okurowski, M. E., 'Building a discourse-tagged corpus in the framework of Rhetorical Structure Theory', Current and New Directions in Discourse and Dialogue, Springer, 2003",
            "Cormen, T. H. et al., Introduction to Algorithms, 4th ed., MIT Press, Chapter 14 (Dynamic Programming)",
        ],
        workedExample:
            "With four EDUs about a storm, the strongest split is usually between the first two EDUs and the last two: the right half begins with 'But' and 'So', so the Contrast and Cause cue bonuses are large. Inside the right half, 'So' makes the last EDU a satellite of the third. Inside the left half, the two descriptive EDUs are balanced and share content words. The DP sums those split scores and reports the bracketed tree.",
    },
};

export default module;
