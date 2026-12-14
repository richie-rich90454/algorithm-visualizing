/** sed-stream-editor.test.ts - Independent regex-based oracle, known output, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./sed-stream-editor";
import type { VisualFrame } from "@/types";

interface Input {
    script: string[];
    lines: string[];
}

/**
 * Independent oracle for the tested subset: one optional address followed by
 * s/re/repl/[g], p, or d. It uses a single regular expression to parse the
 * script instead of the module's character scanner.
 */
function reference({ script, lines }: Input): string[] {
    const out: string[] = [];
    lines.forEach((line, index) => {
        let pattern = line;
        let deleted = false;
        for (const raw of script) {
            const m = /^(?:(\d+|\$|\/(.*?)\/))?([spd])(?:\/(.*?)\/(.*?)\/(g?))?$/.exec(raw.trim());
            if (!m) continue;
            const [, address, addressRegex, op, regex, replacement, flags] = m;
            let applies = true;
            if (address !== undefined) {
                if (address === "$") applies = index === lines.length - 1;
                else if (addressRegex !== undefined)
                    applies = new RegExp(addressRegex).test(pattern);
                else applies = Number(address) === index + 1;
            }
            if (!applies) continue;
            if (op === "s")
                pattern = pattern.replace(new RegExp(regex ?? "", flags ?? ""), replacement ?? "");
            else if (op === "p") out.push(pattern);
            else if (op === "d") {
                deleted = true;
                break;
            }
        }
        if (!deleted) out.push(pattern);
    });
    return out;
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function outputOf(input: unknown): string[] {
    return drain(input).at(-1)!.meta["output"] as string[];
}

function checkFrames(input: Input): void {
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
        expect(frame.entities.filter((e) => e.metadata["row"] === 0)).toHaveLength(
            input.lines.length,
        );
        expect(frame.entities.filter((e) => e.metadata["row"] === 1)).toHaveLength(
            input.script.length,
        );
        expect(frame.entities.some((e) => e.id === "pattern")).toBe(true);
    });
}

describe("sed Stream Editor", () => {
    it("produces the expected output on the default script", () => {
        const input = mod.defaultInput as Input;
        checkFrames(input);
        expect(outputOf(input)).toEqual(["the dog sat", "a dog naps", "a dog naps", "the end"]);
        expect(outputOf(input)).toEqual(reference(input));
    });

    it("matches the independent oracle on several scripts", () => {
        const cases: Input[] = [
            { script: ["s/a/b/"], lines: ["aaa", "baa"] },
            { script: ["s/a/b/g"], lines: ["aaa", "baa"] },
            { script: ["2d"], lines: ["one", "two", "three"] },
            { script: ["$p"], lines: ["one", "two"] },
            { script: ["/o/p"], lines: ["one", "two", "three"] },
            { script: ["2s/x/y/"], lines: ["x", "x"] },
            { script: ["p", "d"], lines: ["a", "b"] },
            { script: ["s/ab/XY/"], lines: ["ab"] },
        ];
        for (const input of cases) {
            expect(outputOf(input), JSON.stringify(input)).toEqual(reference(input));
        }
    });

    it("supports group references in the replacement", () => {
        expect(outputOf({ script: ["s/(a)(b)/\\2\\1/"], lines: ["ab"] })).toEqual(["ba"]);
    });

    it("survives malformed commands and invalid regular expressions", () => {
        for (const input of [
            { script: ["s/[a/"], lines: ["abc"] },
            { script: ["zap"], lines: ["abc"] },
            { script: ["/[a/p"], lines: ["abc"] },
        ]) {
            expect(() => drain(input)).not.toThrow();
            expect(drain(input).length).toBeGreaterThan(1);
        }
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
