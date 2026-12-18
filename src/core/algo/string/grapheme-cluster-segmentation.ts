/**
 * grapheme-cluster-segmentation.ts - Extended grapheme clusters (UAX #29).
 *
 * A grapheme cluster is what a reader perceives as one character: a letter
 * with its accents, an emoji with a skin tone and a joiner, or a flag made of
 * two regional indicators. The rules are applied in order between each pair of
 * neighboring code points; the first rule that matches decides whether to
 * break. This module implements the core rules GB3-GB13 for a text of code
 * points and skips the Indic conjunct rule GB9c.
 *
 *   Time:  O(n) for n code points (the emoji look-back is bounded)
 *   Space: O(n) for the clusters
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const EXTEND = /\p{Grapheme_Extend}/u;
const EMOJI_MODIFIER = /\p{Emoji_Modifier}/u;
const EXT_PICT = /\p{Extended_Pictographic}/u;
const REGIONAL = /\p{Regional_Indicator}/u;
const SPACING = /\p{Mc}/u;
const CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]/u;

function cp(ch: string): number {
    return ch.codePointAt(0) ?? 0;
}

function hangulType(ch: string): "L" | "V" | "T" | "LV" | "LVT" | null {
    const c = cp(ch);
    if ((c >= 0x1100 && c <= 0x115f) || (c >= 0xa960 && c <= 0xa97c)) return "L";
    if ((c >= 0x1160 && c <= 0x11a7) || (c >= 0xd7b0 && c <= 0xd7c6)) return "V";
    if ((c >= 0x11a8 && c <= 0x11ff) || (c >= 0xd7cb && c <= 0xd7fb)) return "T";
    if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 === 0 ? "LV" : "LVT";
    return null;
}

function isPrepend(ch: string): boolean {
    const c = cp(ch);
    return (
        (c >= 0x0600 && c <= 0x0605) ||
        c === 0x06dd ||
        c === 0x070f ||
        (c >= 0x0890 && c <= 0x0891) ||
        c === 0x08e2 ||
        c === 0x0d4e ||
        c === 0x110bd ||
        c === 0x110cd ||
        (c >= 0x111c2 && c <= 0x111c3) ||
        c === 0x1193f ||
        c === 0x11941 ||
        c === 0x11a3a ||
        (c >= 0x11a84 && c <= 0x11a89) ||
        c === 0x11d46 ||
        c === 0x11f02
    );
}

function pictographBeforeJoiner(chars: string[], joinerIndex: number): boolean {
    let j = joinerIndex - 1;
    while (j >= 0 && (EXTEND.test(chars[j] ?? "") || EMOJI_MODIFIER.test(chars[j] ?? ""))) j -= 1;
    return j >= 0 && EXT_PICT.test(chars[j] ?? "");
}

function regionalCountBefore(chars: string[], index: number): number {
    let count = 0;
    let j = index - 1;
    while (j >= 0 && REGIONAL.test(chars[j] ?? "")) {
        count += 1;
        j -= 1;
    }
    return count;
}

interface Decision {
    breakHere: boolean;
    rule: string;
    line: number;
}

function decide(chars: string[], i: number): Decision {
    const prev = chars[i - 1] ?? "";
    const curr = chars[i] ?? "";
    const a = cp(prev);
    const b = cp(curr);

    if (a === 0x0d && b === 0x0a) return { breakHere: false, rule: "GB3 CR × LF", line: 2 };
    if (CONTROL.test(prev)) return { breakHere: true, rule: "GB4 control ÷", line: 2 };
    if (CONTROL.test(curr)) return { breakHere: true, rule: "GB5 ÷ control", line: 2 };

    const ha = hangulType(prev);
    const hb = hangulType(curr);
    if (ha === "L" && (hb === "L" || hb === "V" || hb === "LV" || hb === "LVT")) {
        return { breakHere: false, rule: "GB6 Hangul L ×", line: 3 };
    }
    if ((ha === "LV" || ha === "V") && (hb === "V" || hb === "T")) {
        return { breakHere: false, rule: "GB7 Hangul V ×", line: 3 };
    }
    if ((ha === "LVT" || ha === "T") && hb === "T") {
        return { breakHere: false, rule: "GB8 Hangul T ×", line: 3 };
    }
    if (EXTEND.test(curr) || EMOJI_MODIFIER.test(curr) || b === 0x200d) {
        return { breakHere: false, rule: "GB9 × extend or ZWJ", line: 3 };
    }
    if (SPACING.test(curr)) return { breakHere: false, rule: "GB9a × spacing mark", line: 3 };
    if (isPrepend(prev)) return { breakHere: false, rule: "GB9b prepend ×", line: 3 };
    if (EXT_PICT.test(curr) && a === 0x200d && pictographBeforeJoiner(chars, i - 1)) {
        return { breakHere: false, rule: "GB11 emoji ZWJ ×", line: 5 };
    }
    if (REGIONAL.test(curr) && REGIONAL.test(prev) && regionalCountBefore(chars, i) % 2 === 1) {
        return { breakHere: false, rule: "GB12/13 regional indicator pair", line: 6 };
    }
    return { breakHere: true, rule: "GB999 break", line: 7 };
}

function makeText(items: string[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return items.map((ch, index) => ({
        id: `char-text-${index}`,
        type: "character" as const,
        label: ch,
        value: ch,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, codePoint: `U+${cp(ch).toString(16).toUpperCase().padStart(4, "0")}` },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "a\u0301👩🏽‍💻🇺🇸가\u11A8\r\nb";
    const chars = Array.from(text);

    let step = 0;
    const clusters: string[] = [];
    let current = "";
    let clusterStart = 0;
    let rule = "";

    const frame = (
        description: string,
        codeLineNumber: number,
        start: number,
        focus: number,
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        chars.forEach((_, index) => {
            if (index < start) states.set(index, "sorted");
            else if (index === focus) states.set(index, "comparing");
            else if (index < focus) states.set(index, "active");
        });
        return {
            stepNumber: step,
            entities: makeText(chars, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { clusters: clusters.slice(), current, rule },
        };
    };

    yield frame(`Split "${text}" into grapheme clusters.`, 0, 0, 0);
    step += 1;

    if (chars.length > 0) {
        current = chars[0] ?? "";
        clusters.push(current);
        yield frame("Start the first cluster with the first code point.", 1, 0, 0);
        step += 1;
    }

    for (let i = 1; i < chars.length; i += 1) {
        const curr = chars[i] ?? "";
        yield frame(
            `Consider ${curr} (U+${cp(curr).toString(16).toUpperCase().padStart(4, "0")}).`,
            4,
            clusterStart,
            i,
        );
        step += 1;

        const decision = decide(chars, i);
        rule = decision.rule;
        if (decision.breakHere) {
            clusters.push(curr);
            current = curr;
            clusterStart = i;
            yield frame(`Break before ${curr}: ${decision.rule}.`, decision.line, clusterStart, i);
        } else {
            current += curr;
            clusters[clusters.length - 1] = current;
            yield frame(`Keep ${curr} attached: ${decision.rule}.`, decision.line, clusterStart, i);
        }
        step += 1;
    }

    yield frame(
        `Done: ${clusters.length} cluster(s): ${clusters.join(" | ")}`,
        8,
        chars.length,
        -1,
    );
}

const module: AlgorithmModule = {
    id: "grapheme-cluster-segmentation",
    name: "Grapheme Cluster Segmentation",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "a\u0301👩🏽‍💻🇺🇸가\u11A8\r\nb" },
    visualType: "text",
    run,
    pseudocode: [
        "read the text as code points",
        "start the first cluster with the first code point",
        "apply the CR, LF, and control rules first",
        "keep Hangul jamo, extends, joiners, and spacing marks attached",
        "for each next code point:",
        "keep a pictograph after an emoji joiner",
        "pair regional indicators two at a time",
        "otherwise start a new cluster at the break",
        "return the clusters",
    ],
    education: {
        intuition:
            "Users think in visible characters, not code points. A base letter plus accents, an emoji plus a skin tone and a zero-width joiner, or two regional indicators that form a flag all belong together. UAX #29 encodes that intuition as an ordered list of no-break rules, and the first matching rule wins.",
        invariants: [
            "Concatenating the clusters reproduces the input text exactly.",
            "A control character is always alone in its cluster.",
            "Regional indicators are grouped in pairs from the start of each run.",
        ],
        correctness:
            "The rules are applied in the specified order, so each pair of neighboring code points receives exactly the decision UAX #29 prescribes for the implemented rule set. Appending a code point to the current cluster when the rule says no-break, and starting a new one otherwise, therefore builds exactly the extended grapheme clusters.",
        complexityRationale:
            "Every code point is visited once. The emoji look-back and the regional-indicator count only scan a bounded run of extenders or indicators, so the total work stays linear. The cluster strings hold O(n) data.",
        uses: [
            "Cursor movement and text selection",
            "Truncating or reversing user-visible text",
            "Emoji and accented text processing",
        ],
        references: [
            "The Unicode Consortium, Unicode Standard Annex #29: Unicode Text Segmentation",
            "Davis et al., 'Unicode Text Segmentation', technical report",
        ],
        workedExample:
            'The text "a" + acute is one cluster because GB9 keeps the mark attached. Two regional indicators form one flag by GB12/13, but a third indicator starts a new cluster because the preceding run has even length.',
    },
};

export default module;
