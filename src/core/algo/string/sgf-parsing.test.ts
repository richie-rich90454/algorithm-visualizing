/** Recursive-descent oracle, frame shape, coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./sgf-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent recursive-descent parser producing "ID=v1,v2" entries. */
function parseSgf(text: string): string[] {
    let i = 0;
    const out: string[] = [];

    function readValues(): string[] {
        const values: string[] = [];
        while (text[i] === "[") {
            i += 1;
            let value = "";
            while (i < text.length && text[i] !== "]") {
                if (text[i] === "\\") {
                    value += text[i + 1] ?? "";
                    i += 2;
                } else {
                    value += text[i];
                    i += 1;
                }
            }
            i += 1;
            values.push(value);
        }
        return values;
    }

    function readNode(): void {
        i += 1;
        while (/[A-Z]/.test(text[i] ?? "")) {
            let id = "";
            while (/[A-Z]/.test(text[i] ?? "")) id += text[i++];
            out.push(`${id}=${readValues().join(",")}`);
        }
    }

    function readTree(): void {
        i += 1;
        while (i < text.length && text[i] !== ")") {
            if (text[i] === ";") readNode();
            else if (text[i] === "(") readTree();
            else i += 1;
        }
        i += 1;
    }

    while (i < text.length) {
        if (text[i] === "(") readTree();
        else i += 1;
    }
    return out;
}

function finalMeta(sgf: string): Record<string, unknown> {
    const frames = [...mod.run({ sgf })];
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

describe("SGF Game Tree Parsing", () => {
    it("matches the recursive-descent oracle", () => {
        const cases = [
            "(;GM[1]FF[4]SZ[9]C[main line\\]note];B[ee];W[gc](;B[dd])(;B[cd];W[de]))",
            "(;B[aa];W[bb])",
            "(;FF[4]C[a\\]b\\\\c])",
            "(;GM[1](;B[aa])(;B[bb](;W[cc])(;W[dd])))",
            "",
        ];
        for (const sgf of cases) {
            const meta = finalMeta(sgf);
            expect(meta["propertyList"], sgf).toEqual(parseSgf(sgf));
        }
    });

    it("unescapes brackets inside values", () => {
        const list = finalMeta("(;C[a\\]b])")["propertyList"] as string[];
        expect(list).toEqual(["C=a]b"]);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
