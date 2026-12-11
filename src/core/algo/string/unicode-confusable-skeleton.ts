/**
 * unicode-confusable-skeleton.ts - Canonical skeleton for homoglyph detection.
 *
 * Many code points look identical, so "paypal" and "pаypаl" with a Cyrillic a
 * are different byte strings that a person cannot tell apart. UTS #39 defines
 * a skeleton: decompose with NFD, map every code point to a shared prototype,
 * remove default-ignorable code points, and decompose again. Two strings with
 * the same skeleton are visually confusable.
 *
 *   Time:  O(n) for n code points
 *   Space: O(n) for the skeleton
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

const CONFUSABLE: Record<string, string> = {
    "\u0430": "a", "\u03B1": "a", "\u0435": "e", "\u043E": "o", "\u03BF": "o",
    "\u0440": "p", "\u03C1": "p", "\u0441": "c", "\u0445": "x", "\u0443": "y",
    "\u0456": "i", "\u0131": "i", "\u0455": "s", "\u0501": "d",
    "\u2010": "-", "\u2011": "-", "\u2013": "-", "\u2014": "-",
    "\u2018": "'", "\u2019": "'", "\u201C": "\"", "\u201D": "\"",
    "\u00A0": " ", "\u3000": " ",
    "0": "o", "1": "l", "5": "s",
};

const IGNORABLE = /\p{Default_Ignorable_Code_Point}/u;

function codePoint(ch: string): string {
    return `U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`;
}

function display(ch: string): string {
    if (IGNORABLE.test(ch)) return "\u2205";
    return ch;
}

function skeleton(text: string): string {
    const decomposed = text.normalize("NFD");
    const mapped = [...decomposed]
        .map((ch) => CONFUSABLE[ch] ?? ch)
        .filter((ch) => !IGNORABLE.test(ch))
        .join("");
    return mapped.normalize("NFD");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "p\u0430yp\u0430l\u200B";
    const chars = [...text];

    let step = 0;
    const frame = (
        current: string[],
        description: string,
        codeLineNumber: number,
        active: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: current.map((ch, index) => ({
            id: `char-${index}`,
            type: "character" as const,
            label: display(ch),
            value: ch,
            state: (index === active ? "comparing" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, codePoint: codePoint(ch) },
        })),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { skeleton: current.join(""), length: current.length, ...meta },
    });

    yield frame(chars, `Start from "${text}" as ${chars.length} code point(s).`, 0, -1);
    step += 1;

    const decomposed = [...text.normalize("NFD")];
    yield frame(decomposed, `Canonical decomposition gives ${decomposed.length} code point(s).`, 1, -1, {
        nfd: decomposed.join(""),
    });
    step += 1;

    const mapped: string[] = [];
    for (let index = 0; index < decomposed.length; index += 1) {
        const original = decomposed[index] ?? "";
        const target = CONFUSABLE[original] ?? original;
        mapped.push(target);
        yield frame(
            [...mapped, ...decomposed.slice(index + 1)],
            `${codePoint(original)} maps to ${codePoint(target)}${target === original ? " (identity)" : ""}.`,
            2,
            index,
            { from: original, to: target },
        );
        step += 1;
    }

    const kept: string[] = [];
    const removed: string[] = [];
    for (const ch of mapped) {
        if (IGNORABLE.test(ch)) removed.push(codePoint(ch));
        else kept.push(ch);
    }
    yield frame(kept, `Drop ${removed.length} default-ignorable code point(s)${removed.length > 0 ? `: ${removed.join(", ")}` : ""}.`, 3, -1, {
        removed,
    });
    step += 1;

    const final = kept.join("").normalize("NFD");
    yield frame([...final], `Decompose once more to get "${final}".`, 4, -1, { nfd: final });
    step += 1;

    yield frame([...final], `Done: the skeleton is "${skeleton(text)}".`, 5, -1, { result: skeleton(text) });
}

const module: AlgorithmModule = {
    id: "unicode-confusable-skeleton",
    name: "Unicode Confusable Skeleton",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "p\u0430yp\u0430l\u200B" },
    visualType: "text",
    run,
    pseudocode: [
        "start from the input string",
        "decompose it with canonical NFD",
        "map each code point to its confusable prototype",
        "drop default-ignorable code points",
        "decompose the result with NFD again",
        "done: return the skeleton",
    ],
    education: {
        intuition:
            "Homoglyphs are characters from different scripts that look the same, such as a Latin a and a Cyrillic a. Comparing raw strings misses the disguise, so we first put every character into a canonical shape, called a skeleton. Two strings that look alike end up with the same skeleton even when their bytes differ.",
        invariants: [
            "The skeleton is always in NFD, so it contains no composed characters.",
            "Default-ignorable code points never survive into the skeleton.",
            "Skeleton is idempotent: skeleton(skeleton(x)) equals skeleton(x).",
        ],
        correctness:
            "The prototype table maps every confusable character to the same ASCII representative as its lookalikes, and the table is closed under the identity on those representatives. Canonical decomposition exposes the underlying base characters before mapping. Two strings with the same visible glyphs therefore map to the same sequence, and a second pass changes nothing because the representatives are fixed points.",
        complexityRationale:
            "Decomposition, the per-code-point table lookup, the ignorable filter, and the final decomposition are each a single linear pass over the input, so time is O(n). The intermediate and final strings hold O(n) characters.",
        uses: [
            "Rejecting visually spoofed usernames and domain names",
            "Detecting mixed-script phishing text",
            "Normalizing text before duplicate checks",
        ],
        references: [
            "Unicode Consortium, UTS #39: Unicode Security Mechanisms, 2024",
            "Saint-Andre and Hodges, RFC 8265: PRECIS Framework, 2017",
        ],
        workedExample:
            "The string pаypаl with Cyrillic a decomposes to the same code points, maps each Cyrillic a to Latin a, and drops the trailing zero-width space, leaving paypal. The plain ASCII paypal maps to itself, so the two strings share a skeleton.",
    },
};

export default module;
