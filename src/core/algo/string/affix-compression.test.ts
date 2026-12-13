/**
 * affix-compression.test.ts – Brute-force form-expansion oracle, frame shape,
 * determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./affix-compression";

function collect(input: unknown) {
    return [...mod.run(input)];
}

interface AffixRule {
    remove: string;
    add: string;
}

interface Spec {
    stems: string[];
    prefixes: AffixRule[];
    suffixes: AffixRule[];
}

/** Independent oracle: expand every stem through every single affix pair. */
function expand(spec: Spec): Set<string> {
    const forms = new Set<string>();
    for (const stem of spec.stems) {
        const afterSuffix = [stem];
        for (const rule of spec.suffixes) {
            if (stem.endsWith(rule.remove)) {
                afterSuffix.push(stem.slice(0, stem.length - rule.remove.length) + rule.add);
            }
        }
        for (const word of afterSuffix) {
            forms.add(word);
            for (const rule of spec.prefixes) {
                if (word.startsWith(rule.remove)) {
                    forms.add(rule.add + word.slice(rule.remove.length));
                }
            }
        }
    }
    return forms;
}

const SPEC: Spec = {
    stems: ["play", "box", "happy", "carry"],
    prefixes: [{ remove: "", add: "un" }],
    suffixes: [
        { remove: "", add: "ing" },
        { remove: "y", add: "ies" },
        { remove: "", add: "s" },
    ],
};

describe("Affix Compression", () => {
    it("matches the expansion oracle for generated and non-generated words", () => {
        const forms = expand(SPEC);
        const queries = [
            ...forms,
            "unhappies",
            "happying",
            "boxy",
            "un",
            "carryings",
            "unboxing",
            "happiness",
        ];
        for (const query of queries) {
            const frames = collect({ ...SPEC, query });
            const last = frames[frames.length - 1];
            expect(Boolean(last?.meta["matched"]), query).toBe(forms.has(query));
        }
    });

    it("reports the size of the form set it compresses", () => {
        const forms = expand(SPEC);
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        expect(last?.meta["expandedForms"]).toBe(forms.size);
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
