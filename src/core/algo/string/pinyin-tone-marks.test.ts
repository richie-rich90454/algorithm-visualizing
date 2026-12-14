/**
 * pinyin-tone-marks.test.ts - Inverse diacritic oracle, known conversions,
 * frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { markPhrase, markSyllable, toneTargetVowel } from "./pinyin-tone-marks";

/** Independent inverse table: marked vowel -> base vowel and tone. */
const INVERSE: Record<string, [string, number]> = {};
const MARKS: Record<string, string[]> = {
    a: ["ā", "á", "ǎ", "à"],
    o: ["ō", "ó", "ǒ", "ò"],
    e: ["ē", "é", "ě", "è"],
    i: ["ī", "í", "ǐ", "ì"],
    u: ["ū", "ú", "ǔ", "ù"],
    "ü": ["ǖ", "ǘ", "ǚ", "ǜ"],
};
for (const [vowel, marks] of Object.entries(MARKS)) {
    marks.forEach((mark, index) => {
        INVERSE[mark] = [vowel, index + 1];
    });
}

function stripMarks(text: string): { base: string; tone: number } {
    let base = "";
    let tone = 5;
    for (const ch of text) {
        const inverse = INVERSE[ch];
        if (inverse) {
            base += inverse[0];
            tone = inverse[1];
        } else {
            base += ch;
        }
    }
    return { base, tone };
}

function parseNumbered(syllable: string): { base: string; tone: number } {
    const match = /^([a-z:v]+)([0-5])?$/i.exec(syllable.trim())!;
    const base = match[1]!.toLowerCase().replace(/u:/g, "ü").replace(/v/g, "ü");
    const tone = match[2] ? Number(match[2]) : 5;
    return { base, tone: tone === 0 ? 5 : tone };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Pinyin tone marks", () => {
    const cases = [
        "ni3",
        "hao3",
        "zhong1",
        "xue2",
        "liu2",
        "gui3",
        "lv4",
        "nv3",
        "nu:3",
        "shui3",
        "que4",
        "er2",
        "ma5",
        "ma0",
        "jiong3",
        "zhuang4",
        "qiong2",
    ];

    it("places the mark on the priority vowel", () => {
        expect(markSyllable("ni3")).toBe("nǐ");
        expect(markSyllable("hao3")).toBe("hǎo");
        expect(markSyllable("zhong1")).toBe("zhōng");
        expect(markSyllable("xue2")).toBe("xué");
        expect(markSyllable("liu2")).toBe("liú");
        expect(markSyllable("gui3")).toBe("guǐ");
        expect(markSyllable("lv4")).toBe("lǜ");
        expect(markSyllable("shui3")).toBe("shuǐ");
        expect(markSyllable("ma5")).toBe("ma");
        expect(markPhrase("ni3 hao3")).toBe("nǐ hǎo");
        expect(markSyllable("hello!")).toBe("hello!");
    });

    it("round-trips through the independent inverse table", () => {
        for (const syllable of cases) {
            const expected = parseNumbered(syllable);
            expect(stripMarks(markSyllable(syllable))).toEqual(expected);
        }
    });

    it("agrees on the mark position with a direct priority scan", () => {
        const priority = (base: string): number => {
            const a = base.indexOf("a");
            if (a >= 0) return a;
            const o = base.indexOf("o");
            if (o >= 0) return o;
            const e = base.indexOf("e");
            if (e >= 0) return e;
            const iu = base.indexOf("iu");
            if (iu >= 0) return iu + 1;
            const ui = base.indexOf("ui");
            if (ui >= 0) return ui + 1;
            for (let i = base.length - 1; i >= 0; i -= 1) if ("iuü".includes(base[i]!)) return i;
            return -1;
        };
        for (const syllable of cases) {
            expect(toneTargetVowel(parseNumbered(syllable).base)).toBe(priority(parseNumbered(syllable).base));
        }
    });

    it("reports the converted phrase in the final frame", () => {
        const last = collect().at(-1)!;
        expect(last.meta["output"]).toBe("nǐ hǎo");
        expect(last.meta["syllables"]).toEqual(["nǐ", "hǎo"]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
