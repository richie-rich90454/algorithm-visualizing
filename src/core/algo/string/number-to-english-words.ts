/**
 * number-to-english-words.ts - Spell a non-negative integer in English.
 *
 * The number is split into groups of three digits. Each group is named with a
 * hundreds word, a tens or teen word, and a scale word (thousand, million),
 * then the non-empty groups are joined from most to least significant.
 *
 *   Time:  O(d) over the digits
 *   Space: O(d) for the groups and the result
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TEENS = [
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = ["", "thousand", "million"];

/** Name the last two digits of a group. */
function restWords(rest: number): string {
    if (rest >= 20) {
        const unit = rest % 10;
        return `${TENS[Math.floor(rest / 10)]}${unit > 0 ? `-${ONES[unit]}` : ""}`;
    }
    if (rest >= 10) return TEENS[rest - 10];
    return ONES[rest] ?? "";
}

/** Name a value from 0 to 999. */
function groupWords(group: number): string {
    const parts: string[] = [];
    const hundreds = Math.floor(group / 100);
    if (hundreds > 0) parts.push(`${ONES[hundreds]} hundred`);
    const rest = group % 100;
    if (rest > 0) parts.push(restWords(rest));
    return parts.join(" ");
}

/** Render the phrase built so far, marking the newest characters. */
function makeText(phrase: string, fresh = 0): VisualEntity[] {
    return makeCharacters(phrase).map((char) => {
        const index = Number(char.metadata["index"]);
        const state: EntityState = index >= phrase.length - fresh ? "comparing" : "sorted";
        return { ...char, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 0;
    const n = Math.max(0, Math.min(999999999, requested));

    let step = 0;
    let phrase = "";
    const frame = (
        text: string,
        fresh: number,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, fresh),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { n, phrase, ...meta },
    });

    if (n === 0) {
        phrase = "zero";
        yield frame("zero", 4, "The number is zero, which is spelled \"zero\".", 0);
        step += 1;
        yield frame("zero", 4, "Done: zero.", 6, { groups: [0] });
        return;
    }

    yield frame("", 0, `${n} is not zero, so spell it out.`, 0);
    step += 1;

    const groups: number[] = [];
    let rest = n;
    while (rest > 0) {
        groups.push(rest % 1000);
        rest = Math.floor(rest / 1000);
    }

    yield frame("", 0, `Split ${n} into groups of three digits: [${groups.join(", ")}].`, 1, {
        groups: groups.slice(),
    });
    step += 1;

    for (let g = groups.length - 1; g >= 0; g -= 1) {
        const group = groups[g] as number;
        const scale = SCALES[g] ?? "";
        if (group === 0) {
            yield frame(
                phrase,
                0,
                `The ${scale} group is zero, so skip it.`,
                5,
                { group, scale },
            );
            step += 1;
            continue;
        }

        const hundreds = Math.floor(group / 100);
        if (hundreds > 0) {
            const before = phrase;
            phrase = `${phrase}${phrase ? " " : ""}${ONES[hundreds]} hundred`;
            yield frame(
                phrase,
                phrase.length - before.length,
                `The hundreds digit is ${hundreds}: add "${ONES[hundreds]} hundred".`,
                2,
                { group, hundreds },
            );
            step += 1;
        }

        const restOfGroup = group % 100;
        if (restOfGroup > 0) {
            const words = restWords(restOfGroup);
            const before = phrase;
            phrase = `${phrase}${phrase ? " " : ""}${words}`;
            yield frame(
                phrase,
                phrase.length - before.length,
                `The last two digits are ${restOfGroup}: add "${words}".`,
                3,
                { group, rest: restOfGroup },
            );
            step += 1;
        }

        if (scale) {
            const before = phrase;
            phrase = `${phrase} ${scale}`;
            yield frame(
                phrase,
                phrase.length - before.length,
                `This group is in the ${scale} place.`,
                4,
                { group, scale },
            );
            step += 1;
        }
    }

    yield frame(phrase, 0, `${n} is spelled "${phrase}".`, 6, {
        groups: groups.slice(),
        words: phrase.split(" ").length,
    });
}

const module: AlgorithmModule = {
    id: "number-to-english-words",
    name: "Number to English Words",
    category: "string",
    complexity: { time: "O(d)", space: "O(d)" },
    defaultInput: { n: 1000456 },
    visualType: "text",
    run,
    pseudocode: [
        "if the number is zero, return \"zero\"",
        "split the number into groups of three digits from the right",
        "for each non-empty group, name its hundreds digit",
        "name the last two digits with teen or tens words",
        "append the group's scale word such as thousand or million",
        "skip groups that are all zero",
        "join the group phrases from most to least significant",
    ],
    education: {
        intuition:
            "English numbers are named in blocks of three. Each block reads as hundreds, then tens or teens, then units, and carries a scale name like thousand or million. Writing the blocks from the largest scale down and skipping empty blocks produces the familiar spoken form.",
        invariants: [
            "Every group holds a value from 0 to 999 and is named independently of the others.",
            "The scale attached to a group depends only on its position, three digits per scale.",
            "The phrase built so far always describes the groups already processed, in order.",
        ],
        correctness:
            "The decimal representation is unique and the split into base-1000 groups recovers exactly its digits, so each group value is correct. The group namer covers all values below one thousand by cases on the hundreds, the tens, and the units. Concatenating the named groups from the highest scale down, with the scale word after each non-zero group, yields the standard English name. Empty groups contribute nothing, which matches the convention that a zero block is not spoken.",
        complexityRationale:
            "There are at most three groups for values below one billion, and each group does constant work, so the running time grows with the number of digits. The groups array and the output phrase each hold at most a linear number of characters.",
        uses: [
            "Writing checks and legal amounts in words",
            "Screen readers and text-to-speech front ends",
            "Localizing numeric output in user interfaces",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 2, Section 4.3.2",
            "Conway and Guy, The Book of Numbers, Springer, 1996",
        ],
        workedExample:
            'For 1000007 the groups from the right are 7, 0, 1. The million group gives "one million", the empty thousand group is skipped, and the final group gives "seven", producing "one million seven".',
    },
};

export default module;
