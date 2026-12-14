/** m4-macro-expansion.test.ts - Independent expander, known outputs, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./m4-macro-expansion";
import type { VisualFrame } from "@/types";

function collect(text: string, start: number): { args: string[]; end: number } | null {
    let depth = 0;
    let quote = 0;
    let current = "";
    const args: string[] = [];
    for (let i = start; i < text.length; i += 1) {
        const c = text[i] as string;
        if (c === "`") {
            quote += 1;
            if (depth > 0) current += c;
        } else if (c === "'" && quote > 0) {
            quote -= 1;
            if (depth > 0) current += c;
        } else if (quote > 0) {
            current += c;
        } else if (c === "(") {
            depth += 1;
            if (depth > 1) current += c;
        } else if (c === ")") {
            depth -= 1;
            if (depth === 0) {
                args.push(current);
                return { args, end: i + 1 };
            }
            current += c;
        } else if (c === "," && depth === 1) {
            args.push(current);
            current = "";
        } else {
            current += c;
        }
    }
    return null;
}

function unquote(text: string): string {
    let out = "";
    let depth = 0;
    for (const c of text) {
        if (c === "`") {
            depth += 1;
            if (depth > 1) out += c;
        } else if (c === "'" && depth > 0) {
            depth -= 1;
            if (depth > 0) out += c;
        } else {
            out += c;
        }
    }
    return out;
}

function subst(body: string, name: string, args: string[]): string {
    return body.replace(/\$([0-9#])/g, (_whole, key: string) => {
        if (key === "#") return String(args.length);
        const index = Number(key);
        return index === 0 ? name : (args[index - 1] ?? "");
    });
}

/** Independent recursive expander with its own macro table. */
function reference(input: string): string {
    const macros = new Map<string, string>();
    const budget = { left: 400 };

    const expand = (text: string): string => {
        let out = "";
        let i = 0;
        while (i < text.length && budget.left > 0) {
            budget.left -= 1;
            const c = text[i] as string;
            if (c === "`") {
                let depth = 1;
                let inner = "";
                let j = i + 1;
                while (j < text.length && depth > 0) {
                    const d = text[j] as string;
                    if (d === "`") {
                        depth += 1;
                        if (depth > 1) inner += d;
                    } else if (d === "'") {
                        depth -= 1;
                        if (depth > 0) inner += d;
                    } else {
                        inner += d;
                    }
                    j += 1;
                }
                out += inner;
                i = j;
            } else if (/[A-Za-z_]/.test(c)) {
                let j = i + 1;
                while (j < text.length && /[A-Za-z0-9_]/.test(text[j] as string)) j += 1;
                const name = text.slice(i, j);
                if (name === "dnl") {
                    const newline = text.indexOf("\n", j);
                    i = newline < 0 ? text.length : newline + 1;
                } else if (name === "define" || macros.has(name)) {
                    let args: string[] = [];
                    let end = j;
                    if (text[j] === "(") {
                        const parsed = collect(text, j);
                        if (parsed) {
                            args = parsed.args.map((arg) => unquote(arg.trimStart()));
                            end = parsed.end;
                        }
                    }
                    if (name === "define") {
                        macros.set(args[0] ?? "", args[1] ?? "");
                    } else {
                        out += expand(subst(macros.get(name) ?? "", name, args));
                    }
                    i = end;
                } else {
                    out += name;
                    i = j;
                }
            } else {
                out += c;
                i += 1;
            }
        }
        return out;
    };

    return expand(input);
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function outputOf(input: unknown): string {
    return drain(input).at(-1)!.meta["output"] as string;
}

function checkFrames(input: unknown): void {
    const frames = drain(input);
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        const ids = frame.entities.map((e) => e.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const entity of frame.entities) {
            expect(["cell", "character"]).toContain(entity.type);
        }
    });
}

describe("m4 Macro Expansion", () => {
    it("expands the default input and matches the reference expander", () => {
        const input = mod.defaultInput as { text: string; maxSteps: number };
        checkFrames(input);
        expect(outputOf(input)).toBe("Hello, world! and bye");
        expect(outputOf(input)).toBe(reference(input.text));
    });

    it("matches the independent expander on many inputs", () => {
        const cases = [
            "define(`x', 1) x",
            "define(`sq', $1*$1) sq(5)",
            "define(`a', b) define(`b', c) a",
            "define(`n', $#) n(a,b,c)",
            "define(`q', `$1') q(`hi')",
            "plain `quoted, text' tail",
            "define(`empty', ) empty",
            "dnl comment\nkept",
            "define(`twice', $1$1) twice(`ab')",
        ];
        for (const text of cases) {
            expect(outputOf({ text, maxSteps: 200 }), text).toBe(reference(text));
        }
    });

    it("terminates on a runaway recursive macro", () => {
        const input = { text: "define(`loop', loop) loop", maxSteps: 60 };
        expect(() => drain(input)).not.toThrow();
        const frames = drain(input);
        expect(frames.length).toBeLessThan(200);
        expect(frames.at(-1)!.codeLineNumber).toBe(7);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line), `line ${line}`).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(
            JSON.stringify(drain(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
