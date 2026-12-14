/**
 * arabic-shaping.ts - Pick the Arabic joining form of every letter.
 *
 * Arabic letters connect along the baseline. Each letter has a joining type:
 * dual (D) connects on both sides, right-joining (R) only on its right side,
 * left-joining (L) only on its left side, non-joining (U) on neither, and
 * join-causing (C) such as tatweel behaves like a dual letter. Combining marks
 * (T) are transparent and are skipped when looking for neighbors.
 *
 * For a letter the module decides whether it connects to the previous visible
 * letter (on its right) and to the next one (on its left), then selects the
 * isolated, final, initial, or medial presentation form.
 *
 *   Time:  O(n) for a text of n characters
 *   Space: O(n) for the decisions
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Joining = "D" | "R" | "L" | "U" | "C" | "T";

interface LetterInfo {
    type: Joining;
    isolated: string;
    final?: string;
    initial?: string;
    medial?: string;
}

const LETTERS: Record<string, LetterInfo> = {
    "\u0621": { type: "U", isolated: "\uFE80" },
    "\u0622": { type: "R", isolated: "\uFE81", final: "\uFE82" },
    "\u0623": { type: "R", isolated: "\uFE83", final: "\uFE84" },
    "\u0624": { type: "R", isolated: "\uFE85", final: "\uFE86" },
    "\u0625": { type: "R", isolated: "\uFE87", final: "\uFE88" },
    "\u0626": { type: "D", isolated: "\uFE89", final: "\uFE8A", initial: "\uFE8B", medial: "\uFE8C" },
    "\u0627": { type: "R", isolated: "\uFE8D", final: "\uFE8E" },
    "\u0628": { type: "D", isolated: "\uFE8F", final: "\uFE90", initial: "\uFE91", medial: "\uFE92" },
    "\u0629": { type: "R", isolated: "\uFE93", final: "\uFE94" },
    "\u062A": { type: "D", isolated: "\uFE95", final: "\uFE96", initial: "\uFE97", medial: "\uFE98" },
    "\u062B": { type: "D", isolated: "\uFE99", final: "\uFE9A", initial: "\uFE9B", medial: "\uFE9C" },
    "\u062C": { type: "D", isolated: "\uFE9D", final: "\uFE9E", initial: "\uFE9F", medial: "\uFEA0" },
    "\u062D": { type: "D", isolated: "\uFEA1", final: "\uFEA2", initial: "\uFEA3", medial: "\uFEA4" },
    "\u062E": { type: "D", isolated: "\uFEA5", final: "\uFEA6", initial: "\uFEA7", medial: "\uFEA8" },
    "\u062F": { type: "R", isolated: "\uFEA9", final: "\uFEAA" },
    "\u0630": { type: "R", isolated: "\uFEAB", final: "\uFEAC" },
    "\u0631": { type: "R", isolated: "\uFEAD", final: "\uFEAE" },
    "\u0632": { type: "R", isolated: "\uFEAF", final: "\uFEB0" },
    "\u0633": { type: "D", isolated: "\uFEB1", final: "\uFEB2", initial: "\uFEB3", medial: "\uFEB4" },
    "\u0634": { type: "D", isolated: "\uFEB5", final: "\uFEB6", initial: "\uFEB7", medial: "\uFEB8" },
    "\u0635": { type: "D", isolated: "\uFEB9", final: "\uFEBA", initial: "\uFEBB", medial: "\uFEBC" },
    "\u0636": { type: "D", isolated: "\uFEBD", final: "\uFEBE", initial: "\uFEBF", medial: "\uFEC0" },
    "\u0637": { type: "D", isolated: "\uFEC1", final: "\uFEC2", initial: "\uFEC3", medial: "\uFEC4" },
    "\u0638": { type: "D", isolated: "\uFEC5", final: "\uFEC6", initial: "\uFEC7", medial: "\uFEC8" },
    "\u0639": { type: "D", isolated: "\uFEC9", final: "\uFECA", initial: "\uFECB", medial: "\uFECC" },
    "\u063A": { type: "D", isolated: "\uFECD", final: "\uFECE", initial: "\uFECF", medial: "\uFED0" },
    "\u0641": { type: "D", isolated: "\uFED1", final: "\uFED2", initial: "\uFED3", medial: "\uFED4" },
    "\u0642": { type: "D", isolated: "\uFED5", final: "\uFED6", initial: "\uFED7", medial: "\uFED8" },
    "\u0643": { type: "D", isolated: "\uFED9", final: "\uFEDA", initial: "\uFEDB", medial: "\uFEDC" },
    "\u0644": { type: "D", isolated: "\uFEDD", final: "\uFEDE", initial: "\uFEDF", medial: "\uFEE0" },
    "\u0645": { type: "D", isolated: "\uFEE1", final: "\uFEE2", initial: "\uFEE3", medial: "\uFEE4" },
    "\u0646": { type: "D", isolated: "\uFEE5", final: "\uFEE6", initial: "\uFEE7", medial: "\uFEE8" },
    "\u0647": { type: "D", isolated: "\uFEE9", final: "\uFEEA", initial: "\uFEEB", medial: "\uFEEC" },
    "\u0648": { type: "R", isolated: "\uFEED", final: "\uFEEE" },
    "\u0649": { type: "D", isolated: "\uFEEF", final: "\uFEF0" },
    "\u064A": { type: "D", isolated: "\uFEF1", final: "\uFEF2", initial: "\uFEF3", medial: "\uFEF4" },
    "\u0640": { type: "C", isolated: "\u0640" },
};

function joiningType(ch: string): Joining {
    const code = ch.codePointAt(0) ?? 0;
    if ((code >= 0x064B && code <= 0x065F) || code === 0x0670) return "T";
    return LETTERS[ch]?.type ?? "U";
}

const canJoinRight = (type: Joining): boolean => type === "D" || type === "R" || type === "C";
const canJoinLeft = (type: Joining): boolean => type === "D" || type === "L" || type === "C";

interface Decision {
    char: string;
    type: Joining;
    joinsRight: boolean;
    joinsLeft: boolean;
    form: string;
    glyph: string;
}

function shape(text: string): Decision[] {
    const chars = [...text];
    const types = chars.map(joiningType);
    const previous = Array.from({ length: chars.length }, () => -1);
    const next = Array.from({ length: chars.length }, () => -1);
    let last = -1;
    for (let index = 0; index < chars.length; index += 1) {
        if (types[index] !== "T") {
            previous[index] = last;
            last = index;
        }
    }
    last = -1;
    for (let index = chars.length - 1; index >= 0; index -= 1) {
        if (types[index] !== "T") {
            next[index] = last;
            last = index;
        }
    }

    return chars.map((ch, index) => {
        const type = types[index] as Joining;
        if (type === "T") return { char: ch, type, joinsRight: false, joinsLeft: false, form: "transparent", glyph: ch };
        const info = LETTERS[ch];
        if (!info) return { char: ch, type, joinsRight: false, joinsLeft: false, form: "unchanged", glyph: ch };
        const before = previous[index] as number;
        const after = next[index] as number;
        const joinsRight = before >= 0 && canJoinLeft(types[before] as Joining) && canJoinRight(type);
        const joinsLeft = after >= 0 && canJoinLeft(type) && canJoinRight(types[after] as Joining);
        const form = joinsRight && joinsLeft ? "medial" : joinsRight ? "final" : joinsLeft ? "initial" : "isolated";
        const glyph = (form === "medial" ? info.medial : form === "initial" ? info.initial : form === "final" ? info.final : info.isolated) ?? info.isolated;
        return { char: ch, type, joinsRight, joinsLeft, form, glyph };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { text?: string } | null) ?? {};
    const text = typeof cfg.text === "string" && cfg.text.length > 0 ? cfg.text.slice(0, 40) : "\u0633\u0644\u0627\u0645";
    const chars = [...text];
    const decisions = shape(text);
    let step = 0;
    let focus = -1;

    const frame = (line: number, description: string, meta: Record<string, number | string | boolean> = {}): VisualFrame => {
        const entities: VisualEntity[] = chars.map((ch, index) => ({
            id: `ch-${index}`,
            type: "character" as const,
            label: ch,
            value: ch,
            state: (index === focus ? "active" : index < focus ? "sorted" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                joiningType: decisions[index]?.type ?? "U",
                form: decisions[index]?.form ?? "idle",
                joinsRight: decisions[index]?.joinsRight ?? false,
                joinsLeft: decisions[index]?.joinsLeft ?? false,
            },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                text,
                shaped: decisions.map((decision) => decision.glyph).join(""),
                ...meta,
            },
        };
    };

    yield frame(0, `Join the letters of "${text}"; combining marks are transparent.`, { phase: "setup" });
    step += 1;

    for (let index = 0; index < chars.length; index += 1) {
        focus = index;
        const decision = decisions[index] as Decision;
        yield frame(1, `Letter ${index} is ${decision.char} with joining type ${decision.type}; look at its nearest visible neighbors.`, { index });
        step += 1;
        yield frame(2, decision.joinsRight
            ? `Its right side connects to the previous letter, so it joins rightward.`
            : `Its right side stays free, so it does not join rightward.`, { index, joinsRight: decision.joinsRight });
        step += 1;
        yield frame(3, decision.joinsLeft
            ? `Its left side connects to the next letter, so it joins leftward.`
            : `Its left side stays free, so it does not join leftward.`, { index, joinsLeft: decision.joinsLeft });
        step += 1;
        yield frame(4, `Joining right ${decision.joinsRight ? "yes" : "no"} and left ${decision.joinsLeft ? "yes" : "no"} select the ${decision.form} form.`, {
            index,
            form: decision.form,
        });
        step += 1;
        yield frame(5, `Append ${decision.form} form of ${decision.char}.`, { index, glyph: decision.glyph });
        step += 1;
    }

    focus = -1;
    yield frame(6, `Done: the shaped text is "${decisions.map((decision) => decision.glyph).join("")}".`, {
        forms: decisions.map((decision) => decision.form).join(","),
    });
}

const mod: AlgorithmModule = {
    id: "arabic-shaping",
    name: "Arabic Joining Forms",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "\u0633\u0644\u0627\u0645" },
    visualType: "text",
    run,
    pseudocode: [
        "read the joining type of each letter; marks are transparent",
        "for each letter, find the nearest visible letter on each side",
        "it joins to the right if both sides allow a right connection",
        "it joins to the left if both sides allow a left connection",
        "pick isolated, final, initial, or medial from the two joins",
        "append the matching presentation form and keep the text order",
        "done: report the shaped text and each decision",
    ],
    education: {
        intuition:
            "Arabic letters connect like handwriting: some letters connect on both sides, some only on the right, and a few never connect. Marks such as vowel signs sit between letters but do not break a connection. For each letter the module looks past the marks to its two visible neighbors, decides whether each side connects, and then chooses one of four shapes.",
        invariants: [
            "A transparent mark never changes the neighbor that a letter connects to.",
            "A letter joins rightward only when both it and its previous visible letter allow that side.",
            "The output keeps the input order, and each non-mark letter contributes exactly one form.",
        ],
        correctness:
            "The joining rule is local: a connection exists on a side exactly when both letters meeting at that side can join there. Computing the nearest visible neighbors makes the decision independent of marks. The four cases (both sides, right only, left only, neither) map one-to-one onto medial, final, initial, and isolated, which are the standard Arabic forms.",
        complexityRationale:
            "Two linear scans fill the previous and next visible indices, and one more scan decides each letter, so the time is linear in the text length. Storing one decision per character is linear space.",
        uses: [
            "Rendering Arabic, Persian, and Urdu text",
            "Preparing text for terminal and embedded displays without a shaping engine",
            "Teaching Unicode joining properties",
        ],
        references: [
            "The Unicode Standard, Chapter 9 (Middle East scripts) and the Arabic Joining Type property",
            "Arabic Presentation Forms-A and Forms-B code charts",
        ],
        workedExample:
            "For the word \u0633\u0644\u0627\u0645 the letter \u0633 has no neighbor on its right and a dual neighbor on its left, so it is initial. \u0644 connects on both sides, so it is medial. \u0627 is right-joining, so it is final. \u0645 follows a right-joining letter that cannot connect leftward, so it is isolated.",
    },
};

export default mod;
