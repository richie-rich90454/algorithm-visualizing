/**
 * decode-string.test.ts – Recursive-descent oracle, frame shape, determinism,
 * and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./decode-string";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: recursive descent over the encoded grammar. */
function oracle(text: string): string {
    let i = 0;
    const parse = (): string => {
        let out = "";
        while (i < text.length && text[i] !== "]") {
            const ch = text[i] as string;
            if (ch >= "0" && ch <= "9") {
                let num = 0;
                while (i < text.length && (text[i] as string) >= "0" && (text[i] as string) <= "9") {
                    num = num * 10 + Number(text[i]);
                    i += 1;
                }
                if (text[i] === "[") {
                    i += 1;
                    const inner = parse();
                    i += 1;
                    out += inner.repeat(num);
                }
            } else {
                out += ch;
                i += 1;
            }
        }
        return out;
    };
    return parse();
}

describe("Decode String", () => {
    it("matches the recursive-descent oracle", () => {
        for (const text of ["3[a2[c]]", "2[abc]3[cd]ef", "10[a]", "abc", "2[]", "3[a]2[bc]"]) {
            const frames = collect({ text });
            const last = frames[frames.length - 1];
            expect(last?.meta["decoded"], text).toBe(oracle(text));
        }
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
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
