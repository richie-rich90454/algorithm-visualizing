/**
 * match-rating-approach.ts - Match Rating Approach (MRA) phonetic matching.
 *
 * MRA has two halves. Encoding strips vowels, collapses doubled consonants,
 * and keeps at most six letters. Comparison then deletes letters that line up
 * from the left and from the right, and scores the leftovers against a
 * threshold that shrinks as the codes get longer.
 *
 *   Time:  O(n + m) for names of n and m letters
 *   Space: O(n + m) for the working copies
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const VOWELS = new Set(["A", "E", "I", "O", "U"]);

interface EncodeStep {
    text: string;
    note: string;
    line: number;
}

function encodeSteps(raw: string): EncodeStep[] {
    const steps: EncodeStep[] = [];
    let name = raw.toUpperCase().replace(/[^A-Z]/g, "");
    steps.push({ text: name, note: "keep only uppercase letters", line: 0 });

    let kept = "";
    for (let index = 0; index < name.length; index += 1) {
        const letter = name[index] ?? "";
        if (index === 0 || !VOWELS.has(letter)) kept += letter;
    }
    name = kept;
    steps.push({ text: name, note: "delete vowels except a leading one", line: 1 });

    let collapsed = "";
    for (const letter of name) {
        if (collapsed[collapsed.length - 1] !== letter) collapsed += letter;
    }
    name = collapsed;
    steps.push({ text: name, note: "collapse each doubled consonant", line: 2 });

    if (name.length > 6) name = name.slice(0, 3) + name.slice(-3);
    steps.push({ text: name, note: "keep the first three and last three letters", line: 3 });
    return steps;
}

function encode(raw: string): string {
    const steps = encodeSteps(raw);
    return steps[steps.length - 1]?.text ?? "";
}

function minimumRating(sum: number): number {
    if (sum < 5) return 5;
    if (sum < 8) return 4;
    if (sum < 12) return 3;
    return 2;
}

function matchPass(a: string[], b: string[]): [string[], string[]] {
    const leftA: string[] = [];
    const leftB: string[] = [];
    const shared = Math.min(a.length, b.length);
    for (let index = 0; index < shared; index += 1) {
        if (a[index] !== b[index]) {
            leftA.push(a[index] ?? "");
            leftB.push(b[index] ?? "");
        }
    }
    return [leftA.concat(a.slice(shared)), leftB.concat(b.slice(shared))];
}

interface Comparison {
    rating: number;
    min: number;
    afterLeftA: string;
    afterLeftB: string;
    afterRightA: string;
    afterRightB: string;
    matched: boolean;
}

function compare(codesA: string, codesB: string): Comparison {
    const min = minimumRating(codesA.length + codesB.length);
    if (codesA === codesB && codesA.length > 0) {
        return {
            rating: 6,
            min,
            afterLeftA: "",
            afterLeftB: "",
            afterRightA: "",
            afterRightB: "",
            matched: true,
        };
    }
    if (codesA === "" || codesB === "" || Math.abs(codesA.length - codesB.length) >= 3) {
        return {
            rating: 0,
            min,
            afterLeftA: codesA,
            afterLeftB: codesB,
            afterRightA: codesA,
            afterRightB: codesB,
            matched: false,
        };
    }
    let a = codesA.split("");
    let b = codesB.split("");
    [a, b] = matchPass(a, b);
    const afterLeftA = a.join("");
    const afterLeftB = b.join("");
    a = a.reverse();
    b = b.reverse();
    [a, b] = matchPass(a, b);
    const afterRightA = a.reverse().join("");
    const afterRightB = b.reverse().join("");
    const rating = 6 - Math.max(afterRightA.length, afterRightB.length);
    return {
        rating,
        min,
        afterLeftA,
        afterLeftB,
        afterRightA,
        afterRightB,
        matched: rating >= min,
    };
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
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

function rowOf(entities: VisualEntity[], row: number, text: string, state: EntityState): void {
    if (text.length === 0) {
        entities.push(cell(row, 0, "empty", "idle"));
        return;
    }
    for (let index = 0; index < text.length; index += 1) {
        entities.push(cell(row, index, text[index] ?? "", state));
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: string; b?: string } | null) ?? {};
    const rawA = (typeof task.a === "string" ? task.a : "Catherine").slice(0, 200);
    const rawB = (typeof task.b === "string" ? task.b : "Kathryn").slice(0, 200);
    const stepsA = encodeSteps(rawA);
    const stepsB = encodeSteps(rawB);
    const codeA = stepsA[stepsA.length - 1]?.text ?? "";
    const codeB = stepsB[stepsB.length - 1]?.text ?? "";
    const result = compare(codeA, codeB);
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: VisualFrame["meta"] = {},
        rows?: Array<[string, EntityState]>,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const shown = rows ?? [
            [rawA, "idle"],
            [rawB, "idle"],
            [codeA, "sorted"],
            [codeB, "sorted"],
        ];
        shown.forEach(([text, state], index) => rowOf(entities, index, text, state));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                codeA,
                codeB,
                minRating: result.min,
                rating: result.rating,
                matched: result.matched,
                ...extra,
            },
        };
    };

    yield frame(`Encode ${rawA} and ${rawB}.`, 0, {}, [
        [rawA, "active"],
        [rawB, "active"],
    ]);
    step += 1;

    for (const [raw, steps] of [
        [rawA, stepsA],
        [rawB, stepsB],
    ] as Array<[string, EncodeStep[]]>) {
        for (const stage of steps) {
            yield frame(
                `${raw}: ${stage.note} gives ${stage.text || "empty"}.`,
                stage.line,
                { stage: stage.note },
                [
                    [raw, "active"],
                    [stage.text, "sorted"],
                ],
            );
            step += 1;
        }
    }

    yield frame(
        `Codes ${codeA || "empty"} and ${codeB || "empty"} have length difference ${Math.abs(codeA.length - codeB.length)}.`,
        4,
    );
    step += 1;
    yield frame(
        `The length sum ${codeA.length + codeB.length} gives a minimum rating of ${result.min}.`,
        5,
    );
    step += 1;

    yield frame(
        `Left to right leaves "${result.afterLeftA || "empty"}" and "${result.afterLeftB || "empty"}".`,
        6,
        { afterLeftA: result.afterLeftA, afterLeftB: result.afterLeftB },
        [
            [result.afterLeftA, "comparing"],
            [result.afterLeftB, "comparing"],
        ],
    );
    step += 1;
    yield frame(
        `Right to left leaves "${result.afterRightA || "empty"}" and "${result.afterRightB || "empty"}".`,
        7,
        { afterRightA: result.afterRightA, afterRightB: result.afterRightB },
        [
            [result.afterRightA, "comparing"],
            [result.afterRightB, "comparing"],
        ],
    );
    step += 1;
    yield frame(
        `Rating 6 minus ${Math.max(result.afterRightA.length, result.afterRightB.length)} is ${result.rating}.`,
        8,
    );
    step += 1;
    yield frame(
        `Rating ${result.rating} against minimum ${result.min}: ${result.matched ? "the names match" : "the names do not match"}.`,
        9,
    );
}

const module: AlgorithmModule = {
    id: "match-rating-approach",
    name: "Match Rating Approach",
    category: "string",
    complexity: { time: "O(n + m)", space: "O(n + m)" },
    defaultInput: { a: "Catherine", b: "Kathryn" },
    visualType: "grid",
    run,
    pseudocode: [
        "clean both names to uppercase letters",
        "delete vowels except a leading vowel",
        "collapse each doubled consonant",
        "keep the first three and last three letters",
        "if the code lengths differ by three or more, reject",
        "read the minimum rating from the length-sum table",
        "scan left to right and delete matching letters",
        "scan right to left and delete matching letters",
        "subtract the longer leftover from six to get the rating",
        "accept when the rating reaches the minimum",
    ],
    education: {
        intuition:
            "Two spellings of the same name should reduce to similar short codes. MRA first squeezes each name into at most six letters by dropping vowels and repeated consonants. It then checks how many letters still disagree after a left-to-right pass and a right-to-left pass, because matching pairs that drift out of alignment should not be counted twice. A shorter code pair needs a higher rating, which the length-sum table encodes.",
        invariants: [
            "An encoded name is at most six letters and contains no vowels after the first position.",
            "Each comparison pass keeps the relative order of the unmatched letters.",
            "The rating is at most six and decreases as more letters remain unmatched.",
        ],
        correctness:
            "The encoding is a deterministic sequence of deletions and a truncation, so equal inputs give equal codes. The comparison passes delete only positions where both codes hold the same letter, so they never remove a letter that has no partner. After the two passes, the larger leftover is the number of letters that could not be paired; subtracting it from six is exactly the number of paired positions credited by the algorithm. The threshold table is monotone in the combined length, so longer codes tolerate more leftovers.",
        complexityRationale:
            "Encoding scans each name once and builds strings shorter than the input, and each comparison pass scans the shorter code, so the total work is linear in the two name lengths. The working arrays hold at most the original letters, giving linear space.",
        uses: [
            "Airline and census name matching from the 1977 Western Airlines system",
            "Deduplicating passenger and customer records",
            "Teaching threshold-based phonetic comparison",
        ],
        references: [
            "Moore, G. B., Kuhns, J. L., Trefftzs, J. L., and Montgomery, C. A. Accessing Individual Records from Personal Data Files Using Nonunique Identifiers, NIST SP 500-2, 1977",
            "Howard, J. P. Phonetic Spelling Algorithm Implementations for R, Journal of Statistical Software 95(8), 2020",
            "Christen, P. Data Matching, Springer, 2012",
        ],
        workedExample:
            "Byrne encodes to BYRN and Boern to BRN. The length sum is 7, so the minimum rating is 4. The forward pass removes nothing that aligns, and the backward pass pairs N with N and R with R, leaving Y unmatched. The rating is 6 - 1 = 5, which clears the threshold, so the names match.",
    },
};

export default module;
