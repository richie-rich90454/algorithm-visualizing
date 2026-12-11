/** Independent tokenizer, frame shape, termination, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./shell-word-splitting";
import type { VisualFrame } from "@/types";

/** Independent scanner written as a flat loop over the raw string. */
function reference(text: string): string[] {
    const words: string[] = [];
    let current = "";
    let active = false;
    let i = 0;
    while (i < text.length) {
        const ch = text[i] as string;
        if (ch === "'" || ch === '"') {
            const quote = ch;
            active = true;
            i += 1;
            while (i < text.length && text[i] !== quote) {
                if (quote === '"' && text[i] === "\\" && ['"', "\\", "$", "`"].includes(text[i + 1] ?? "")) {
                    current += text[i + 1] as string;
                    i += 2;
                } else {
                    current += text[i] as string;
                    i += 1;
                }
            }
            i += 1;
        } else if (ch === "\\") {
            active = true;
            if (i + 1 < text.length) {
                current += text[i + 1] as string;
                i += 2;
            } else {
                current += ch;
                i += 1;
            }
        } else if (/\s/.test(ch)) {
            if (active) {
                words.push(current);
                current = "";
                active = false;
            }
            i += 1;
        } else {
            current += ch;
            active = true;
            i += 1;
        }
    }
    if (active) words.push(current);
    return words;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Shell Word Splitting", () => {
    const cases = [
        (mod.defaultInput as { text: string }).text,
        "a b",
        "'a b' c",
        '""',
        "''",
        "a\\ b",
        '"a\\"b"',
        'a"b c"d',
        "'unterminated",
        "one\ttwo\nthree",
        "\\",
    ];

    for (const text of cases) {
        it(`splits ${JSON.stringify(text)} like the reference`, () => {
            const list = frames({ text });
            checkShape(list, text === (mod.defaultInput as { text: string }).text);
            const meta = list[list.length - 1]?.meta;
            expect(meta?.["words"]).toEqual(reference(text));
        });
    }

    it("keeps an empty quoted word", () => {
        const list = frames({ text: 'a "" b' });
        expect(list[list.length - 1]?.meta["words"]).toEqual(["a", "", "b"]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
