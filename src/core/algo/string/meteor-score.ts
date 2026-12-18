/**
 * meteor-score.ts - METEOR Score with a Greedy Alignment.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * METEOR compares a candidate sentence with a reference by aligning their
 * words, then rewarding that alignment with a harmonic mean of precision and
 * recall while punishing fragmented matches. This visualization uses the
 * classic left-to-right greedy matcher: each candidate word claims the first
 * still-unused identical reference word. Matched words that are adjacent in
 * both sentences form a chunk, and more chunks lower the final score.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|candidate| * |reference|) for the greedy scan
 *   Space: O(|reference|) for the used flags and the match list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the candidate words, row 1 the reference words.
 *   - The word under inspection is YELLOW (comparing).
 *   - Paired words are BLUE (active) or GREEN (sorted) in the candidate.
 *   - A candidate word that finds no partner turns RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The score lies in [0, 1]; identical sentences score 1.
 *   - Every reference word is used at most once.
 *   - A match keeps the order of the candidate scan, so chunks are well defined.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function tokensOf(text: string): string[] {
    const trimmed = text.trim();
    return trimmed.length === 0 ? [] : trimmed.split(/\s+/);
}

function tokenEntity(
    id: string,
    label: string,
    row: number,
    col: number,
    state: EntityState,
): VisualEntity {
    return {
        id,
        type: "character" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { candidate?: string; reference?: string } | null) ?? {};
    const candidateText = (
        typeof task.candidate === "string" ? task.candidate : "the cat sat on the mat"
    ).slice(0, 400);
    const referenceText = (
        typeof task.reference === "string" ? task.reference : "the cat is on the mat"
    ).slice(0, 400);
    const candidate = tokensOf(candidateText);
    const reference = tokensOf(referenceText);

    const used: boolean[] = new Array(reference.length).fill(false);
    const matches: Array<[number, number]> = [];
    let active = -1;
    let searchIndex = -1;
    let step = 0;

    let chunks = 0;
    let precision = 0;
    let recall = 0;
    let fmean = 0;
    let penalty = 0;
    let score = 0;

    const matchedCandidate = (index: number): boolean => matches.some(([c]) => c === index);
    const matchedReference = (index: number): boolean => used[index] === true;

    const recomputeChunks = (): number => {
        let count = 0;
        for (let k = 0; k < matches.length; k += 1) {
            const current = matches[k] as [number, number];
            const previous = matches[k - 1];
            if (!previous || current[0] !== previous[0] + 1 || current[1] !== previous[1] + 1)
                count += 1;
        }
        return count;
    };

    const frame = (line: number, description: string): VisualFrame => {
        const entities: VisualEntity[] = [];
        candidate.forEach((word, index) => {
            const state: EntityState = matchedCandidate(index)
                ? "sorted"
                : index === active
                  ? "comparing"
                  : index < active
                    ? "error"
                    : "idle";
            entities.push(tokenEntity(`cand-${index}`, word, 0, index, state));
        });
        reference.forEach((word, index) => {
            const state: EntityState = matchedReference(index)
                ? "active"
                : index === searchIndex
                  ? "comparing"
                  : "idle";
            entities.push(tokenEntity(`ref-${index}`, word, 1, index, state));
        });
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                candidate: candidate.slice(),
                reference: reference.slice(),
                matches: matches.map(([c, r]) => [c, r]),
                matched: matches.length,
                chunks,
                precision,
                recall,
                fmean,
                penalty,
                score,
                candidateLength: candidate.length,
                referenceLength: reference.length,
            },
        };
        step += 1;
        return result;
    };

    yield frame(
        0,
        `Split the candidate (${candidate.length} words) and the reference (${reference.length} words).`,
    );
    yield frame(1, "Mark every reference word as unused before aligning.");

    for (let index = 0; index < candidate.length; index += 1) {
        active = index;
        const word = candidate[index] as string;
        yield frame(2, `Take candidate word ${index + 1}: "${word}".`);

        let found = -1;
        for (let j = 0; j < reference.length; j += 1) {
            if (!used[j] && reference[j] === word) {
                found = j;
                break;
            }
        }
        searchIndex = found;
        yield frame(
            3,
            found >= 0
                ? `The first unused "${word}" in the reference is at position ${found + 1}.`
                : `No unused reference word equals "${word}".`,
        );

        if (found >= 0) {
            used[found] = true;
            matches.push([index, found]);
            yield frame(4, `Pair candidate ${index + 1} with reference ${found + 1}.`);
        } else {
            yield frame(5, `Leave candidate word ${index + 1} unmatched.`);
        }
    }

    const matched = matches.length;
    precision = candidate.length === 0 ? 0 : matched / candidate.length;
    recall = reference.length === 0 ? 0 : matched / reference.length;
    yield frame(
        6,
        `Matched ${matched}: precision = ${precision.toFixed(3)}, recall = ${recall.toFixed(3)}.`,
    );

    fmean = matched === 0 ? 0 : (precision * recall) / (0.9 * precision + 0.1 * recall);
    yield frame(7, `Weighted harmonic mean F = ${fmean.toFixed(3)}.`);

    chunks = recomputeChunks();
    penalty = matched === 0 ? 0 : 0.5 * Math.pow(chunks / matched, 3);
    yield frame(
        8,
        `${chunks} chunk(s) over ${matched} match(es): penalty = ${penalty.toFixed(4)}.`,
    );

    score = fmean * (1 - penalty);
    yield frame(9, `Done: METEOR = ${score.toFixed(4)}.`);
}

const module: AlgorithmModule = {
    id: "meteor-score",
    name: "METEOR Score",
    category: "string",
    complexity: { time: "O(|candidate| * |reference|)", space: "O(|reference|)" },
    defaultInput: { candidate: "the cat sat on the mat", reference: "the cat is on the mat" },
    visualType: "text",
    run,
    pseudocode: [
        "split the candidate and the reference into words",
        "mark every reference word as unused",
        "for each candidate word in order",
        "find the first unused reference word with the same text",
        "if one exists, pair them and mark it used",
        "otherwise leave the candidate word unmatched",
        "compute precision m/|candidate| and recall m/|reference|",
        "combine them into the weighted harmonic mean F",
        "count chunks and set penalty = 0.5 (chunks/m)^3",
        "done: score = F (1 - penalty)",
    ],
    education: {
        intuition:
            "A translation metric should reward matching words but also prefer matches that stay together. METEOR first aligns candidate words with identical reference words, then scores the alignment with a precision-recall harmonic mean. Consecutive matches that are adjacent in both sentences form a chunk; many short chunks mean the words are scattered, so a cubic penalty shrinks the score.",
        invariants: [
            "Each reference word is claimed by at most one candidate word.",
            "A candidate word is paired only with an identical reference word.",
            "The number of matches never exceeds the smaller sentence length.",
            "Chunks partition the matches into maximal runs adjacent in both sentences.",
        ],
        correctness:
            "The greedy scan visits every candidate word once and records a pair exactly when an unused identical reference word remains, so the match count is the number of pairs found and the used flags stay consistent. Precision and recall are the usual fractions of matched words. The chunk count is computed from consecutive match pairs, so the penalty depends only on the alignment, and the final product is the documented METEOR formula.",
        complexityRationale:
            "Each candidate word scans the reference once, which is O(|candidate| * |reference|); the chunk pass is linear in the matches. The used flags and match list hold at most one entry per reference word, giving linear space.",
        uses: [
            "Evaluating machine translation output",
            "Comparing generated captions with human references",
            "Teaching precision, recall, and fragmentation penalties",
        ],
        references: [
            "Banerjee and Lavie, METEOR: An Automatic Metric for MT Evaluation, 2005",
            "Lavie and Agarwal, METEOR: An Automatic Metric for MT Evaluation with Improved Correlation, 2007",
        ],
        workedExample:
            'Candidate "the cat sat on the mat" against "the cat is on the mat" matches the, cat, on, the, and mat: five matches in two chunks. Precision and recall are both 5/6, F is 5/6, and the penalty 0.5 (2/5)^3 lowers the score to about 0.807.',
    },
};

export default module;
