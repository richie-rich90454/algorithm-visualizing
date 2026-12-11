/**
 * unicode-bidi-algorithm.ts - Reorder a paragraph with the Unicode Bidi Algorithm.
 *
 * The UBA turns logical text into visual order. It picks a paragraph level
 * from the first strong character, resolves weak types (combining marks,
 * numbers, separators), resolves neutral runs to a direction, assigns an
 * embedding level to every character, and finally reverses runs from the
 * highest level down. This module covers the common case with no explicit
 * embedding or isolate controls and no bracket pairs.
 *
 *   Time:  O(n + maxLevel · n) for n characters
 *   Space: O(n) for types, levels, and the reordered output
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

type BidiType = "L" | "R" | "AL" | "EN" | "AN" | "ES" | "ET" | "CS" | "NSM" | "B" | "S" | "WS" | "ON";

interface Item {
    ch: string;
    index: number;
    type: BidiType;
    level: number;
}

function classify(ch: string): BidiType {
    const cp = ch.codePointAt(0) ?? 0;
    if (/\p{M}/u.test(ch)) return "NSM";
    if (cp === 0x09) return "S";
    if (cp === 0x0a || cp === 0x0d || cp === 0x2029) return "B";
    if (cp === 0x20 || cp === 0x00a0 || (cp >= 0x2000 && cp <= 0x200a) || cp === 0x3000) return "WS";
    if (cp >= 0x30 && cp <= 0x39) return "EN";
    if (cp >= 0x0660 && cp <= 0x0669) return "AN";
    if (cp >= 0x05d0 && cp <= 0x05ea) return "R";
    if ((cp >= 0x0620 && cp <= 0x064a) || (cp >= 0x066e && cp <= 0x06d3) || (cp >= 0x06fa && cp <= 0x06fc)) return "AL";
    if (cp === 0x2b || cp === 0x2d) return "ES";
    if (cp === 0x23 || cp === 0x24 || cp === 0x25 || cp === 0x26) return "ET";
    if (cp === 0x2c || cp === 0x2e || cp === 0x3a || cp === 0x3b) return "CS";
    if (/\p{L}/u.test(ch)) return "L";
    return "ON";
}

const strongOf = (type: BidiType, fallback: "L" | "R"): "L" | "R" => {
    if (type === "L") return "L";
    if (type === "R" || type === "AL" || type === "EN" || type === "AN") return "R";
    return fallback;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; paragraphLevel?: number } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "abc \u05D0\u05D1\u05D2 123";
    const items: Item[] = [...text].map((ch, index) => ({ ch, index, type: classify(ch), level: 0 }));

    const firstStrong = items.find((item) => item.type === "L" || item.type === "R" || item.type === "AL");
    const base = task.paragraphLevel === 0 || task.paragraphLevel === 1
        ? task.paragraphLevel
        : firstStrong?.type === "L" ? 0 : firstStrong ? 1 : 0;
    items.forEach((item) => { item.level = base; });
    const sos: "L" | "R" = base % 2 === 0 ? "L" : "R";
    const eos: "L" | "R" = sos;

    let step = 0;
    let order = items.map((item) => item.index);
    let reversals = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const byIndex = new Map(items.map((item) => [item.index, item]));
        const result: VisualFrame = {
            stepNumber: step,
            entities: order.map((index, position) => {
                const item = byIndex.get(index) as Item;
                const state: EntityState = position === 0 ? "idle" : item.level > base ? "comparing" : "idle";
                return {
                    id: `char-${index}`,
                    type: "character" as const,
                    label: item.ch,
                    value: item.ch,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { index, position, bidiClass: item.type, level: item.level, codePoint: `U+${(item.ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}` },
                };
            }),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: {
                paragraphLevel: base,
                classes: items.map((item) => item.type).join(" "),
                levels: items.map((item) => item.level),
                visual: order.map((index) => items[index]?.ch ?? "").join(""),
                reversals,
                ...meta,
            },
        };
        step += 1;
        return result;
    };

    yield frame(`Paragraph level ${base} from the first strong character; start in logical order.`, 0);

    yield frame("Assign a bidi class to every character.", 1, { classes: items.map((item) => item.type).join(" ") });

    let previous: BidiType = sos;
    let changed = 0;
    for (const item of items) {
        if (item.type === "NSM") {
            item.type = previous;
            changed += 1;
        }
        previous = item.type;
    }
    yield frame(changed > 0 ? `W1: ${changed} combining mark(s) inherited the previous class.` : "W1: no combining marks, nothing changes.", 2);

    let lastStrong: BidiType = sos;
    changed = 0;
    for (const item of items) {
        if (item.type === "EN" && lastStrong === "AL") {
            item.type = "AN";
            changed += 1;
        }
        if (item.type === "L" || item.type === "R" || item.type === "AL") lastStrong = item.type;
    }
    yield frame(changed > 0 ? `W2: ${changed} European digit(s) after Arabic letters became Arabic numbers.` : "W2: no European digits follow Arabic letters.", 3);

    changed = 0;
    for (const item of items) {
        if (item.type === "AL") {
            item.type = "R";
            changed += 1;
        }
    }
    yield frame(`W3: ${changed} Arabic letter(s) treated as right-to-left.`, 3);

    changed = 0;
    for (let i = 1; i + 1 < items.length; i += 1) {
        const current = items[i] as Item;
        const before = items[i - 1] as Item;
        const after = items[i + 1] as Item;
        if (current.type === "ES" && before.type === "EN" && after.type === "EN") {
            current.type = "EN";
            changed += 1;
        } else if (current.type === "CS" && before.type === "EN" && after.type === "EN") {
            current.type = "EN";
            changed += 1;
        } else if (current.type === "CS" && before.type === "AN" && after.type === "AN") {
            current.type = "AN";
            changed += 1;
        }
    }
    yield frame(`W4: ${changed} separator(s) between matching numbers became numbers.`, 4);

    changed = 0;
    for (let i = 0; i < items.length; i += 1) {
        if ((items[i] as Item).type !== "ET") continue;
        let end = i;
        while (end < items.length && (items[end] as Item).type === "ET") end += 1;
        const before = i > 0 ? (items[i - 1] as Item).type : "";
        const after = end < items.length ? (items[end] as Item).type : "";
        if (before === "EN" || after === "EN") {
            for (let k = i; k < end; k += 1) {
                (items[k] as Item).type = "EN";
                changed += 1;
            }
        }
        i = end - 1;
    }
    yield frame(`W5: ${changed} terminator(s) next to European digits became digits.`, 4);

    changed = 0;
    for (const item of items) {
        if (item.type === "ES" || item.type === "ET" || item.type === "CS") {
            item.type = "ON";
            changed += 1;
        }
    }
    yield frame(`W6: ${changed} remaining separator(s) or terminator(s) became neutral.`, 5);

    changed = 0;
    lastStrong = sos;
    for (const item of items) {
        if (item.type === "EN" && lastStrong === "L") {
            item.type = "L";
            changed += 1;
        }
        if (item.type === "L" || item.type === "R") lastStrong = item.type;
    }
    yield frame(`W7: ${changed} European digit(s) after a left-to-right strong type became L.`, 5);

    const isNeutral = (type: BidiType): boolean => type === "B" || type === "S" || type === "WS" || type === "ON";
    changed = 0;
    for (let i = 0; i < items.length; i += 1) {
        if (!isNeutral((items[i] as Item).type)) continue;
        let end = i;
        while (end < items.length && isNeutral((items[end] as Item).type)) end += 1;
        const before = strongOf(i > 0 ? (items[i - 1] as Item).type : sos, sos);
        const after = strongOf(end < items.length ? (items[end] as Item).type : eos, eos);
        if (before === after) {
            for (let k = i; k < end; k += 1) (items[k] as Item).type = before;
            changed += end - i;
        }
        i = end - 1;
    }
    yield frame(`N1: ${changed} neutral character(s) took a matching strong direction.`, 6);

    changed = 0;
    for (const item of items) {
        if (item.type === "ON" || item.type === "WS" || item.type === "B" || item.type === "S") {
            item.type = base % 2 === 0 ? "L" : "R";
            changed += 1;
        }
    }
    yield frame(`N2: ${changed} remaining neutral character(s) took the paragraph direction.`, 6);

    for (const item of items) {
        if (item.level % 2 === 0) {
            if (item.type === "R") item.level += 1;
            else if (item.type === "EN" || item.type === "AN") item.level += 2;
        } else if (item.type === "L" || item.type === "EN" || item.type === "AN") {
            item.level += 1;
        }
    }
    yield frame(`Assign levels: ${items.map((item) => item.level).join(", ")}.`, 7);

    const reset = (index: number): void => {
        const item = items[index] as Item;
        if (item.level !== base) {
            item.level = base;
            changed += 1;
        }
    };
    changed = 0;
    for (let i = 0; i < items.length; i += 1) {
        const type = (items[i] as Item).type;
        if (type === "B" || type === "S") {
            reset(i);
            for (let j = i - 1; j >= 0 && (items[j] as Item).type === "WS"; j -= 1) reset(j);
        }
    }
    for (let i = items.length - 1; i >= 0 && (items[i] as Item).type === "WS"; i -= 1) reset(i);
    yield frame(`L1: reset ${changed} separator or trailing whitespace level(s) to ${base}.`, 8);

    interface Cluster { indices: number[]; level: number }
    const clusters: Cluster[] = [];
    for (const item of items) {
        const last = clusters[clusters.length - 1];
        if (last && /\p{M}/u.test(item.ch)) last.indices.push(item.index);
        else clusters.push({ indices: [item.index], level: item.level });
    }
    const clusterOrder = clusters.map((_, index) => index);
    const maxLevel = items.length > 0 ? Math.max(...items.map((item) => item.level)) : 0;
    const oddLevels = items.map((item) => item.level).filter((level) => level % 2 === 1);
    const minOdd = oddLevels.length > 0 ? Math.min(...oddLevels) : maxLevel + 1;
    let reversedAnything = false;
    for (let level = maxLevel; level >= minOdd; level -= 1) {
        let i = 0;
        while (i < clusterOrder.length) {
            if ((clusters[clusterOrder[i] as number] as Cluster).level >= level) {
                let j = i;
                while (j < clusterOrder.length && (clusters[clusterOrder[j] as number] as Cluster).level >= level) j += 1;
                if (j - i > 1) {
                    const slice = clusterOrder.slice(i, j).reverse();
                    clusterOrder.splice(i, j - i, ...slice);
                    reversals += 1;
                    order = clusterOrder.flatMap((clusterIndex) => (clusters[clusterIndex] as Cluster).indices);
                    reversedAnything = true;
                    yield frame(`L2: reverse the run at level ${level} from position ${i} to ${j - 1}.`, 9, { level, from: i, to: j - 1 });
                }
                i = j;
            } else {
                i += 1;
            }
        }
    }
    if (!reversedAnything) {
        yield frame("L2: no odd level, so the visual order equals the logical order.", 9);
    }

    order = clusterOrder.flatMap((clusterIndex) => (clusters[clusterIndex] as Cluster).indices);
    yield frame(`Done: visual order is "${order.map((index) => items[index]?.ch ?? "").join("")}".`, 10);
}

const module: AlgorithmModule = {
    id: "unicode-bidi-algorithm",
    name: "Unicode Bidirectional Algorithm",
    category: "string",
    complexity: { time: "O(n + maxLevel · n)", space: "O(n)" },
    defaultInput: { text: "abc \u05D0\u05D1\u05D2 123" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the paragraph; find its base direction",
        "assign a bidi class to every character",
        "resolve combining marks to the previous class",
        "resolve numbers after Arabic letters to Arabic numbers",
        "resolve separators and terminators next to numbers",
        "turn remaining weak types into neutral",
        "resolve neutral runs between matching strong directions",
        "assign an embedding level to each character",
        "reset separators and trailing whitespace to the base level",
        "reorder by reversing runs from the highest level down",
        "done: return the visual order",
    ],
    education: {
        intuition:
            "Text is stored in logical order but painted in visual order. In a mixed paragraph, a Hebrew or Arabic run reads right to left while the surrounding English reads left to right, and numbers have their own rules. The bidi algorithm assigns each character a direction and a nesting level, then mirrors the runs so each script reads the right way.",
        invariants: [
            "The final order is a permutation of the input: no character is lost or duplicated.",
            "A character's level has the same parity as its resolved direction relative to the paragraph.",
            "Runs at an odd level are reversed; runs at an even level keep their order.",
        ],
        correctness:
            "Each phase implements one rule group of UAX #9: weak types are resolved left to right, neutral runs take a direction from their strong neighbors or the paragraph, and implicit levels follow the parity of the embedding level. L1 restores separators and trailing whitespace to the paragraph level as required. L2 reverses every maximal run at each level from the maximum down to the lowest odd level, which is exactly the specified reordering. Applying those steps to the resolved levels therefore yields the specified visual order.",
        complexityRationale:
            "Classification, weak resolution, neutral resolution, and level assignment are linear passes. Reordering performs at most maxLevel passes over the clusters, so time is O(n + maxLevel·n) and the arrays of types, levels, and indices take O(n) space.",
        uses: [
            "Rendering mixed Hebrew, Arabic, and Latin text",
            "Editors and terminals that display right-to-left input",
            "Laying out labels that combine numbers with bidirectional scripts",
        ],
        references: [
            "Unicode Consortium, UAX #9: Unicode Bidirectional Algorithm, 2024",
            "Davis, The Bidirectional Algorithm, Unicode Standard Annex #9",
        ],
        workedExample:
            "For abc followed by Hebrew alef-bet-gimel, the paragraph is left-to-right. The Hebrew letters get level 1 and are reversed to gimel-bet-alef, while abc stays put, giving abc followed by the reversed Hebrew run.",
    },
};

export default module;
