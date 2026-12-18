/**
 * unicode-word-segmentation.ts - Word boundaries (UAX #29).
 *
 * Word segmentation assigns a Word_Break class to each code point and then
 * applies the boundary rules in order between each pair of characters. The
 * first rule that matches decides. Extend, Format, and ZWJ characters attach
 * to what precedes them, so most rules compare the nearest non-ignorable
 * neighbors instead of the immediate pair.
 *
 *   Time:  O(n) for n code points
 *   Space: O(n) for the segments
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type WordClass =
    | "CR"
    | "LF"
    | "Newline"
    | "Extend"
    | "ZWJ"
    | "Regional_Indicator"
    | "Format"
    | "Katakana"
    | "Hebrew_Letter"
    | "ALetter"
    | "Single_Quote"
    | "Double_Quote"
    | "MidNumLet"
    | "MidLetter"
    | "MidNum"
    | "Numeric"
    | "ExtendNumLet"
    | "WSegSpace"
    | "Any";

const EXTEND = /\p{Grapheme_Extend}/u;
const EXT_PICT = /\p{Extended_Pictographic}/u;
const ALETTER = /\p{L}/u;
const NUMERIC = /\p{Nd}/u;

function codePoint(ch: string): number {
    return ch.codePointAt(0) ?? 0;
}

function wordClass(ch: string): WordClass {
    const c = codePoint(ch);
    if (c === 0x0d) return "CR";
    if (c === 0x0a) return "LF";
    if (c === 0x0b || c === 0x0c || c === 0x85 || c === 0x2028 || c === 0x2029) return "Newline";
    if (c === 0x200d) return "ZWJ";
    if (c >= 0x1f1e6 && c <= 0x1f1ff) return "Regional_Indicator";
    if (
        (c >= 0x30a0 && c <= 0x30ff) ||
        (c >= 0x31f0 && c <= 0x31ff) ||
        (c >= 0x32d0 && c <= 0x32fe) ||
        (c >= 0x3300 && c <= 0x3357) ||
        (c >= 0xff66 && c <= 0xff9d)
    ) {
        return "Katakana";
    }
    if (
        (c >= 0x05d0 && c <= 0x05ea) ||
        (c >= 0x05ef && c <= 0x05f2) ||
        (c >= 0xfb1d && c <= 0xfb4f)
    ) {
        return "Hebrew_Letter";
    }
    if (c === 0x27) return "Single_Quote";
    if (c === 0x22) return "Double_Quote";
    if (
        c === 0x2e ||
        c === 0x2018 ||
        c === 0x2019 ||
        c === 0x2024 ||
        c === 0xfe52 ||
        c === 0xff07 ||
        c === 0xff0e
    ) {
        return "MidNumLet";
    }
    if (
        c === 0x3a ||
        c === 0x00b7 ||
        c === 0x0387 ||
        c === 0x05f4 ||
        c === 0x2027 ||
        c === 0xfe13 ||
        c === 0xfe55 ||
        c === 0xff1a
    ) {
        return "MidLetter";
    }
    if (
        c === 0x2c ||
        c === 0x3b ||
        c === 0x037e ||
        c === 0x0589 ||
        c === 0x060c ||
        c === 0x060d ||
        c === 0x066c ||
        c === 0x07f8 ||
        c === 0x2044 ||
        c === 0xfe10 ||
        c === 0xfe14 ||
        c === 0xfe50 ||
        c === 0xfe54 ||
        c === 0xff0c ||
        c === 0xff1b
    ) {
        return "MidNum";
    }
    if (
        c === 0x5f ||
        c === 0x203f ||
        c === 0x2040 ||
        c === 0x2054 ||
        (c >= 0xfe33 && c <= 0xfe34) ||
        (c >= 0xfe4d && c <= 0xfe4f) ||
        c === 0xff3f
    ) {
        return "ExtendNumLet";
    }
    if (
        c === 0x20 ||
        c === 0x1680 ||
        (c >= 0x2000 && c <= 0x2006) ||
        (c >= 0x2008 && c <= 0x200a) ||
        c === 0x205f ||
        c === 0x3000
    ) {
        return "WSegSpace";
    }
    if (EXTEND.test(ch) || c === 0x200c) return "Extend";
    if (c === 0x00ad || c === 0x200b || c === 0x2060 || c === 0xfeff) return "Format";
    if (NUMERIC.test(ch)) return "Numeric";
    if (ALETTER.test(ch)) return "ALetter";
    return "Any";
}

const IGNORABLE = new Set<WordClass>(["Extend", "Format", "ZWJ"]);
const AH = new Set<WordClass>(["ALetter", "Hebrew_Letter"]);
const MID_LETTER = new Set<WordClass>(["MidLetter", "MidNumLet", "Single_Quote"]);
const MID_NUM = new Set<WordClass>(["MidNum", "MidNumLet", "Single_Quote"]);

interface Decision {
    breakHere: boolean;
    rule: string;
    line: number;
}

function decide(classes: WordClass[], chars: string[], i: number): Decision {
    const prev = classes[i - 1] ?? "Any";
    const curr = classes[i] ?? "Any";
    if (prev === "CR" && curr === "LF") return { breakHere: false, rule: "WB3 CR x LF", line: 2 };
    if (prev === "Newline" || prev === "CR" || prev === "LF")
        return { breakHere: true, rule: "WB3a newline /", line: 2 };
    if (curr === "Newline" || curr === "CR" || curr === "LF")
        return { breakHere: true, rule: "WB3b / newline", line: 2 };
    if (prev === "ZWJ" && EXT_PICT.test(chars[i] ?? ""))
        return { breakHere: false, rule: "WB3c ZWJ x pictograph", line: 0 };
    if (prev === "WSegSpace" && curr === "WSegSpace")
        return { breakHere: false, rule: "WB3d space x space", line: 0 };
    if (IGNORABLE.has(curr)) return { breakHere: false, rule: "WB4 x extend/format/ZWJ", line: 1 };

    let left = i - 1;
    while (left >= 0 && IGNORABLE.has(classes[left] ?? "Any")) left -= 1;
    let left2 = left - 1;
    while (left2 >= 0 && IGNORABLE.has(classes[left2] ?? "Any")) left2 -= 1;
    let right2 = i + 1;
    while (right2 < classes.length && IGNORABLE.has(classes[right2] ?? "Any")) right2 += 1;

    const p = left >= 0 ? (classes[left] ?? "Any") : "Any";
    const p2 = left2 >= 0 ? (classes[left2] ?? "Any") : "Any";
    const c = curr;
    const next = right2 < classes.length ? (classes[right2] ?? "Any") : "Any";

    if (AH.has(p) && AH.has(c)) return { breakHere: false, rule: "WB5 letter x letter", line: 5 };
    if (AH.has(p) && MID_LETTER.has(c) && AH.has(next))
        return { breakHere: false, rule: "WB6 letter x mid + letter", line: 5 };
    if (AH.has(p2) && MID_LETTER.has(p) && AH.has(c))
        return { breakHere: false, rule: "WB7 letter + mid x letter", line: 5 };
    if (p === "Hebrew_Letter" && c === "Single_Quote")
        return { breakHere: false, rule: "WB7a Hebrew x quote", line: 6 };
    if (p === "Hebrew_Letter" && c === "Double_Quote" && next === "Hebrew_Letter")
        return { breakHere: false, rule: "WB7b Hebrew x quote + Hebrew", line: 6 };
    if (p2 === "Hebrew_Letter" && p === "Double_Quote" && c === "Hebrew_Letter")
        return { breakHere: false, rule: "WB7c Hebrew + quote x Hebrew", line: 6 };
    if (p === "Numeric" && c === "Numeric")
        return { breakHere: false, rule: "WB8 number x number", line: 6 };
    if (AH.has(p) && c === "Numeric")
        return { breakHere: false, rule: "WB9 letter x number", line: 6 };
    if (p === "Numeric" && AH.has(c))
        return { breakHere: false, rule: "WB10 number x letter", line: 6 };
    if (p2 === "Numeric" && MID_NUM.has(p) && c === "Numeric")
        return { breakHere: false, rule: "WB11 number + mid x number", line: 6 };
    if (p === "Numeric" && MID_NUM.has(c) && next === "Numeric")
        return { breakHere: false, rule: "WB12 number x mid + number", line: 6 };
    if (p === "Katakana" && c === "Katakana")
        return { breakHere: false, rule: "WB13 Katakana x Katakana", line: 7 };
    if (
        (AH.has(p) || p === "Numeric" || p === "Katakana" || p === "ExtendNumLet") &&
        c === "ExtendNumLet"
    ) {
        return { breakHere: false, rule: "WB13a x ExtendNumLet", line: 7 };
    }
    if (p === "ExtendNumLet" && (AH.has(c) || c === "Numeric" || c === "Katakana")) {
        return { breakHere: false, rule: "WB13b ExtendNumLet x", line: 7 };
    }
    if (c === "Regional_Indicator" && p === "Regional_Indicator") {
        let count = 0;
        let j = left;
        while (j >= 0) {
            if (classes[j] === "Regional_Indicator") {
                count += 1;
                j -= 1;
                while (j >= 0 && IGNORABLE.has(classes[j] ?? "Any")) j -= 1;
            } else {
                break;
            }
        }
        if (count % 2 === 1)
            return { breakHere: false, rule: "WB15/16 regional indicator pair", line: 8 };
    }
    return { breakHere: true, rule: "WB999 break", line: 4 };
}

function makeText(chars: string[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return chars.map((ch, index) => ({
        id: `char-text-${index}`,
        type: "character" as const,
        label: ch,
        value: ch,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            index,
            codePoint: `U+${codePoint(ch).toString(16).toUpperCase().padStart(4, "0")}`,
        },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text =
        typeof task.text === "string"
            ? task.text
            : "Hello, world!\nCan't stop e\u0301 3.14 snake_case 🇺🇸  end";
    const chars = [...text];
    const classes = chars.map(wordClass);

    let step = 0;
    const breaks: number[] = [];
    const frame = (
        i: number,
        description: string,
        line: number,
        rule: string,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const boundary of breaks)
            for (let j = 0; j < boundary; j += 1) states.set(j, "sorted");
        if (i > 0) states.set(i - 1, "comparing");
        if (i < chars.length) states.set(i, "comparing");
        const result: VisualFrame = {
            stepNumber: step,
            entities: makeText(chars, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                boundary: i,
                rule,
                breaks: [...breaks],
                segmentCount: breaks.length + 1,
                ...extra,
            },
        };
        step += 1;
        return result;
    };

    yield {
        stepNumber: step,
        entities: makeText(chars),
        edges: [],
        description: `Assign Word_Break classes to ${chars.length} code point(s).`,
        codeLineNumber: 3,
        layout: "text",
        meta: { classes: classes.join(" "), length: chars.length },
    };
    step += 1;

    for (let i = 1; i < chars.length; i += 1) {
        const decision = decide(classes, chars, i);
        if (decision.breakHere) breaks.push(i);
        yield frame(i, `${decision.rule} at boundary ${i}.`, decision.line, decision.rule, {
            left: chars[i - 1] ?? "",
            right: chars[i] ?? "",
            leftClass: classes[i - 1] ?? "Any",
            rightClass: classes[i] ?? "Any",
        });
    }

    const segments: string[] = [];
    if (chars.length > 0) {
        let start = 0;
        for (const boundary of breaks) {
            segments.push(chars.slice(start, boundary).join(""));
            start = boundary;
        }
        segments.push(chars.slice(start).join(""));
    }

    yield {
        stepNumber: step,
        entities: makeText(
            chars,
            new Map(chars.map((_, index) => [index, "sorted" as EntityState])),
        ),
        edges: [],
        description: `Done: ${segments.length} segment(s): ${segments.map((segment) => JSON.stringify(segment)).join(", ")}.`,
        codeLineNumber: 4,
        layout: "text",
        meta: { segments, segmentCount: segments.length, breaks: [...breaks] },
    };
}

const module: AlgorithmModule = {
    id: "unicode-word-segmentation",
    name: "Unicode Word Segmentation",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hello, world!\nCan't stop e\u0301 3.14 snake_case 🇺🇸  end" },
    visualType: "text",
    run,
    pseudocode: [
        "ZWJ x emoji; space x space stay joined",
        "Extend, Format, and ZWJ attach to the previous character",
        "CR x LF; break before and after newlines",
        "assign each code point its word-break class",
        "otherwise break at the boundary; the segments are the result",
        "letters join letters; a mid letter joins only when a letter follows",
        "Hebrew letters join quotes; numbers join numbers and letters",
        "Katakana and ExtendNumLet extend runs",
        "regional indicators pair up left to right",
    ],
    education: {
        intuition:
            "Word boundaries are not just spaces. A rule table looks at the Word_Break classes on both sides of a boundary: letters stick to letters, a period sticks to digits only inside a number, and combining marks or joiners attach to whatever came before. The first matching rule wins.",
        invariants: [
            "The segments always partition the input in order.",
            "A boundary is never placed between a character and an Extend, Format, or ZWJ character that follows it.",
            "Each rule is tested in the order fixed by UAX #29, so earlier rules override later ones.",
        ],
        correctness:
            "For each boundary the decision function walks the rule list from WB3 to WB999 and returns at the first match, which is exactly the UAX #29 specification. The nearest non-ignorable neighbors are used wherever the rules say to ignore Extend, Format, and ZWJ. Collecting the boundaries that survive and slicing the input at them therefore yields the specified word segments.",
        complexityRationale:
            "Each boundary performs a constant number of class lookups, and the backward scans skip only ignorable characters, which are amortized across the whole text. Assigning classes and building the segments are linear, so time is O(n). The class array and the segments use O(n) space.",
        uses: [
            "Text editors and search that need word selection",
            "Tokenizers and spell checkers",
            "Grapheme-aware input handling in internationalized apps",
        ],
        references: [
            "Unicode Consortium, UAX #29: Unicode Text Segmentation, 2024",
            "Davis and Iancu, Word Break Property, Unicode Character Database",
        ],
        workedExample:
            'In "can\'t", the apostrophe is a Single_Quote between two letters, so WB6 and WB7 keep the whole word together. In "3.14", the period is a MidNum between digits, so WB11 and WB12 keep the number together. A space between words matches no joining rule and receives a WB999 break.',
    },
};

export default module;
