/**
 * bcp47-language-tag-parsing.ts – BCP 47 Language Tag Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A language tag such as "zh-yue-Hant-TW-1901-a-bbb-x-priv" is a hyphen-
 * separated list of subtags with fixed roles. The parser walks the subtags in
 * order: the language first, then optional extlangs, script, region, variants,
 * extensions (each introduced by a one-character singleton), and finally
 * private-use subtags after the singleton "x".
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every subtag is examined a constant number of times
 *   Space: O(n) for the classified list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The subtag being classified is YELLOW (comparing).
 *   - Subtags already classified are GREEN (sorted).
 *   - The role list after the tag grows from left to right.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The subtags joined by hyphens always reconstruct the input tag.
 *   - Roles appear in the canonical order language, extlang, script, region,
 *     variant, extension, private use.
 *   - A singleton other than "x" starts an extension; "x" starts private use.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** The role assigned to one subtag. */
type SubtagRole =
    | "language"
    | "extlang"
    | "script"
    | "region"
    | "variant"
    | "extension"
    | "private-use"
    | "unknown";

/** One classified subtag. */
interface Subtag {
    value: string;
    role: SubtagRole;
    index: number;
}

/** Pseudocode line for each role. */
const ROLE_LINE: Record<SubtagRole, number> = {
    language: 1,
    extlang: 2,
    script: 3,
    region: 4,
    variant: 5,
    extension: 6,
    "private-use": 7,
    unknown: 1,
};

/** Short labels used in the on-screen role list. */
const ROLE_LABEL: Record<SubtagRole, string> = {
    language: "lang",
    extlang: "extlang",
    script: "script",
    region: "region",
    variant: "var",
    extension: "ext",
    "private-use": "priv",
    unknown: "?",
};

/**
 * Classify every subtag of a tag, in order.
 *
 * @param subtags The tag split on hyphens.
 * @returns The classified subtags.
 */
function classify(subtags: string[]): Subtag[] {
    const out: Subtag[] = [];
    let i = 0;
    if (subtags.length === 0) {
        return out;
    }
    const first = subtags[0] ?? "";
    if (first.toLowerCase() === "x") {
        for (; i < subtags.length; i += 1) {
            out.push({ value: subtags[i] ?? "", role: "private-use", index: i });
        }
        return out;
    }
    out.push({ value: first, role: "language", index: 0 });
    i = 1;
    if (/^[a-z]{2,3}$/i.test(first)) {
        let extlangs = 0;
        while (i < subtags.length && extlangs < 3 && /^[a-z]{3}$/i.test(subtags[i] ?? "")) {
            out.push({ value: subtags[i] ?? "", role: "extlang", index: i });
            i += 1;
            extlangs += 1;
        }
    }
    if (i < subtags.length && /^[a-z]{4}$/i.test(subtags[i] ?? "")) {
        out.push({ value: subtags[i] ?? "", role: "script", index: i });
        i += 1;
    }
    if (i < subtags.length && /^([a-z]{2}|\d{3})$/i.test(subtags[i] ?? "")) {
        out.push({ value: subtags[i] ?? "", role: "region", index: i });
        i += 1;
    }
    while (i < subtags.length && /^([a-z0-9]{5,8}|\d[a-z0-9]{3})$/i.test(subtags[i] ?? "")) {
        out.push({ value: subtags[i] ?? "", role: "variant", index: i });
        i += 1;
    }
    while (
        i < subtags.length &&
        /^[a-z0-9]$/i.test(subtags[i] ?? "") &&
        (subtags[i] ?? "").toLowerCase() !== "x"
    ) {
        out.push({ value: subtags[i] ?? "", role: "extension", index: i });
        i += 1;
        while (i < subtags.length && /^[a-z0-9]{2,8}$/i.test(subtags[i] ?? "")) {
            out.push({ value: subtags[i] ?? "", role: "extension", index: i });
            i += 1;
        }
    }
    if (i < subtags.length && (subtags[i] ?? "").toLowerCase() === "x") {
        for (; i < subtags.length; i += 1) {
            out.push({ value: subtags[i] ?? "", role: "private-use", index: i });
        }
    }
    for (; i < subtags.length; i += 1) {
        out.push({ value: subtags[i] ?? "", role: "unknown", index: i });
    }
    return out;
}

/**
 * Build the character row for a tag and the roles classified so far.
 *
 * @param tag The original tag.
 * @param roles Roles assigned so far, in order.
 * @param active Character range of the subtag being classified, or null.
 * @returns Character entities for the text layout.
 */
function makeView(
    tag: string,
    roles: SubtagRole[],
    active: [number, number] | null,
): VisualEntity[] {
    const display = `${tag}  |  ${roles.map((role) => ROLE_LABEL[role]).join(" ")}`;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < tag.length) {
            if (active && index >= active[0] && index <= active[1]) {
                state = "comparing";
            } else if (active && index < active[0]) {
                state = "sorted";
            }
        }
        return { ...char, state };
    });
}

/**
 * The BCP 47 parser generator.
 *
 * @param input `{ tag }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { tag?: string } | null) ?? {};
    const tag = typeof task.tag === "string" ? task.tag : "zh-yue-Hant-TW-1901-a-bbb-x-priv";
    const subtags = tag.split("-").filter((part) => part.length > 0);
    const classified = classify(subtags);

    const ranges: Array<[number, number]> = [];
    let offset = 0;
    for (const part of subtags) {
        ranges.push([offset, offset + part.length - 1]);
        offset += part.length + 1;
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeView(tag, [], null),
        edges: [],
        description: `Splitting "${tag}" into ${subtags.length} subtags.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { tag, subtags: subtags.length, roles: [] },
    };
    step += 1;

    const roles: SubtagRole[] = [];
    for (const entry of classified) {
        roles.push(entry.role);
        const range = ranges[entry.index] ?? [0, 0];
        yield {
            stepNumber: step,
            entities: makeView(tag, roles.slice(), range),
            edges: [],
            description: `Subtag ${entry.index + 1} "${entry.value}" is the ${entry.role}.`,
            codeLineNumber: ROLE_LINE[entry.role],
            layout: "text",
            meta: { tag, subtag: entry.value, role: entry.role, roles: roles.slice() },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeView(tag, roles.slice(), null),
        edges: [],
        description: `Parsed "${tag}" into ${roles.length} subtags.`,
        codeLineNumber: 8,
        layout: "text",
        meta: { tag, subtags: subtags.length, roles: roles.slice() },
    };
}

/** The BCP 47 module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A language tag is a small grammar of hyphen-separated pieces. Position and length decide the role: a two-letter piece early on is a language or region, a four-letter piece is a script, a five-to-eight-character piece is a variant, and a single character opens an extension or private-use section.",
        invariants: [
            "The concatenation of the subtags with hyphens equals the input tag.",
            "The language is always the first subtag unless the tag is private use only.",
            "Once a singleton appears, every following subtag belongs to that extension or to private use.",
        ],
        correctness:
            "The parser consumes subtags in the order fixed by the grammar and matches each with the length and character-class test for its role. Because the tests are mutually exclusive by length at each position, a subtag can only be assigned one role, and the index bookkeeping records it exactly once. Joining the recorded values reproduces the tag, so no subtag is lost or invented.",
        complexityRationale:
            "The tag is split once and each subtag is tested against a constant number of regular expressions, so the running time is linear in the number of characters. The classified list and the displayed row are linear in the same size.",
        uses: [
            "HTTP Accept-Language negotiation",
            "Choosing fonts, collation, and translations",
            "Validating locale settings in configuration",
        ],
        references: [
            "Phillips and Davis, RFC 5646: Tags for Identifying Languages, 2009",
            "The Unicode Common Locale Data Repository (CLDR) language tag conventions",
        ],
        workedExample:
            'In "zh-yue-Hant-TW-1901-a-bbb-x-priv", zh is the language, yue is an extlang, Hant is the script, TW is the region, 1901 is a variant, a-bbb is an extension, and x-priv is private use. Irregular grandfathered tags such as i-klingon are treated structurally here.',
    },
    id: "bcp47-language-tag-parsing",
    name: "BCP 47 Language Tag Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Exercises language, extlang, script, region, variant, extension, private use.
    defaultInput: { tag: "zh-yue-Hant-TW-1901-a-bbb-x-priv" },
    visualType: "text",
    run,
    pseudocode: [
        "split the tag on hyphens",
        "the first subtag is the language",
        "while the next subtag is three letters, record an extlang",
        "if it is four letters, record a script",
        "if it is two letters or three digits, record a region",
        "while it looks like a variant, record it",
        "a one-character singleton starts an extension; collect its subtags",
        "after x, record the remaining subtags as private use",
        "done: report the classified subtags",
    ],
};

export default module;
