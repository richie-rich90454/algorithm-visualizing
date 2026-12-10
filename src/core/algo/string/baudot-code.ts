/**
 * baudot-code.ts - Baudot / ITA2 Five-Bit Telegraph Code.
 *
 * The Baudot code packs each character into five bits. One code space is
 * shared by two character sets, letters and figures, and two latch codes
 * switch between them: LTRS selects letters and FIGS selects figures. The
 * digits live on the figures side of the same codes as the top letter row.
 * This module encodes text into groups of five bits and tracks the latch.
 *
 *   Time:  O(n) for n characters
 *   Space: O(n) for the bit groups
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const FIGS_CODE = 27;
const LTRS_CODE = 31;
const SPACE_CODE = 4;
const LF_CODE = 8;
const CR_CODE = 2;

/** Code value to letter, in the ITA2 assignment. */
const LETTERS: string[] = [
    "", "E", "\r", "A", " ", "S", "I", "U",
    "\n", "D", "R", "J", "N", "F", "C", "K",
    "T", "Z", "L", "W", "H", "Y", "P", "Q",
    "O", "B", "G", "", "M", "X", "V", "",
];

/** Figures side: the digits sit on the Q W E R T Y U I O P codes. */
const FIGURES: string[] = new Array<string>(32).fill("");
FIGURES[1] = "3";
FIGURES[6] = "8";
FIGURES[7] = "7";
FIGURES[10] = "4";
FIGURES[16] = "5";
FIGURES[19] = "2";
FIGURES[21] = "6";
FIGURES[22] = "0";
FIGURES[23] = "1";
FIGURES[24] = "9";
FIGURES[SPACE_CODE] = " ";
FIGURES[LF_CODE] = "\n";
FIGURES[CR_CODE] = "\r";

interface GroupStep {
    group: string;
    codeLine: number;
    description: string;
    figures: boolean;
}

interface EncodeResult {
    steps: GroupStep[];
    groups: string[];
    figures: boolean;
}

const bitsOf = (code: number): string => code.toString(2).padStart(5, "0");

function encode(text: string): EncodeResult {
    const groups: string[] = [];
    const steps: GroupStep[] = [];
    let figures = false;

    const emit = (code: number, codeLine: number, description: string): void => {
        const group = bitsOf(code);
        groups.push(group);
        steps.push({ group, codeLine, description, figures });
    };

    for (const ch of text) {
        if (/[A-Za-z]/.test(ch)) {
            if (figures) {
                figures = false;
                emit(LTRS_CODE, 2, `Letter "${ch}" while in figures: emit LTRS 11111.`);
            }
            const code = LETTERS.indexOf(ch.toUpperCase());
            if (code >= 0) emit(code, 4, `"${ch.toUpperCase()}" is code ${bitsOf(code)} in letters mode.`);
            continue;
        }
        if (/[0-9]/.test(ch)) {
            if (!figures) {
                figures = true;
                emit(FIGS_CODE, 3, `Digit "${ch}" while in letters: emit FIGS 11011.`);
            }
            const code = FIGURES.indexOf(ch);
            if (code >= 0) emit(code, 4, `"${ch}" is code ${bitsOf(code)} in figures mode.`);
            continue;
        }
        if (ch === " ") {
            emit(SPACE_CODE, 5, "Space is code 00100.");
            continue;
        }
        if (ch === "\n" || ch === "\r") {
            const code = ch === "\n" ? LF_CODE : CR_CODE;
            emit(code, 5, `Line break is code ${bitsOf(code)}.`);
            continue;
        }
        steps.push({
            group: "",
            codeLine: 6,
            description: `Skip unsupported character "${ch}".`,
            figures,
        });
    }
    return { steps, groups, figures };
}

function makeText(text: string, highlight = 0): VisualEntity[] {
    const states = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) {
        if (highlight > 0 && i >= text.length - highlight) states.set(i, "comparing");
        else states.set(i, "sorted");
    }
    return makeCharacters(text).map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hi 42 there!";
    const result = encode(text);
    const shown = result.groups.join(" ");

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCharacters(text).map((entity) => ({ ...entity, state: "idle" as const })),
        edges: [],
        description: `Encode "${text}" with the five-bit Baudot / ITA2 code.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { groups: 0, figures: false },
    };
    step += 1;

    let letters = 0;
    let digits = 0;
    let skipped = 0;
    for (const ch of text) {
        if (/[A-Za-z]/.test(ch)) letters += 1;
        else if (/[0-9]/.test(ch)) digits += 1;
        else if (ch !== " " && ch !== "\n" && ch !== "\r") skipped += 1;
    }
    yield {
        stepNumber: step,
        entities: makeCharacters(text).map((entity) => ({ ...entity, state: "idle" as const })),
        edges: [],
        description: `Classify ${letters} letter(s), ${digits} digit(s), and ${skipped} unsupported character(s).`,
        codeLineNumber: 1,
        layout: "text",
        meta: { letters, digits, skipped },
    };
    step += 1;

    let built = "";
    for (const snapshot of result.steps) {
        if (snapshot.group !== "") built = built === "" ? snapshot.group : `${built} ${snapshot.group}`;
        yield {
            stepNumber: step,
            entities: makeText(built, snapshot.group === "" ? 0 : 5),
            edges: [],
            description: snapshot.description,
            codeLineNumber: snapshot.codeLine,
            layout: "text",
            meta: {
                groups: built === "" ? 0 : built.split(" ").length,
                figures: snapshot.figures,
                shift: snapshot.figures ? "figures" : "letters",
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeText(shown, shown.length).map((entity) => ({
            ...entity,
            state: "sorted" as const,
        })),
        edges: [],
        description: `Done: ${result.groups.length} five-bit groups; final shift is ${
            result.figures ? "figures" : "letters"
        }.`,
        codeLineNumber: 7,
        layout: "text",
        meta: {
            groups: result.groups.length,
            figures: result.figures,
            output: shown,
        },
    };
}

const module: AlgorithmModule = {
    id: "baudot-code",
    name: "Baudot Code",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hi 42 there!" },
    visualType: "text",
    run,
    pseudocode: [
        "start in letters mode with an empty output",
        "for each character, classify it as a letter, digit, space, or line break",
        "a letter in figures mode first emits the LTRS shift",
        "a digit in letters mode first emits the FIGS shift",
        "append the 5-bit code of the character in the current mode",
        "space and line break use their own fixed codes",
        "skip characters outside the supported set",
        "done: report the 5-bit groups and the final shift state",
    ],
    education: {
        intuition:
            "Five bits give only 32 codes, too few for letters, digits, and punctuation at once. Baudot solves this by sharing the code space between two sets and switching with latch codes: FIGS turns the next codes into figures until LTRS turns them back. Encoding is a tiny state machine that sometimes emits a shift before the character it wants.",
        invariants: [
            "Every emitted group is exactly five bits.",
            "A digit is always preceded by a FIGS latch and a letter after figures is always preceded by LTRS.",
            "The space and line-break codes are identical in both modes and do not change the latch.",
        ],
        correctness:
            "Each supported character has exactly one code in the current mode, and the latch is updated before that code is emitted, so the decoder reading the same stream applies the same mode. The shift codes are idempotent in effect: repeating FIGS or LTRS never changes the interpretation. Therefore the group sequence decodes back to the original characters, and unsupported characters are the only ones dropped.",
        complexityRationale:
            "Each character is examined once and appends at most two five-bit groups (a shift plus the code). The output is proportional to the input length, giving O(n) time and O(n) space.",
        uses: [
            "Historical teleprinter and telegraph networks",
            "Teaching fixed-width codes and modal state",
            "Museum and retro-computing demonstrations of paper tape",
        ],
        references: [
            "International Telegraph Union, International Telegraph Alphabet No. 2 (ITA2)",
            "Baudot, Système de télégraphie rapide, 1874",
        ],
        workedExample:
            'For "2A": the digit 2 arrives in letters mode, so FIGS 11011 is emitted, then the code of W 10011 (the figures side of 2). The letter A follows while still in figures, so LTRS 11111 is emitted, then A 00011. The result is 11011 10011 11111 00011.',
    },
};

export default module;
