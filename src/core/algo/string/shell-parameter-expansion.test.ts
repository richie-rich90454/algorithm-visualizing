/** Hand-computed expansion table as an independent oracle, plus frame and termination checks. */
import { describe, expect, it } from "vitest";
import mod from "./shell-parameter-expansion";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function output(template: string, variables: Record<string, string> = {}): string {
    const final = frames({ template, variables }).at(-1) as VisualFrame;
    return final.meta["output"] as string;
}

describe("Shell Parameter Expansion", () => {
    it("produces well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("matches hand-computed expansions", () => {
        expect(output("Hi $NAME", { NAME: "Ada" })).toBe("Hi Ada");
        expect(output("${NAME:-anon}")).toBe("anon");
        expect(output("${NAME:-anon}", { NAME: "" })).toBe("anon");
        expect(output("${NAME-anon}", { NAME: "" })).toBe("");
        expect(output("${NAME+yes}", { NAME: "" })).toBe("yes");
        expect(output("${MISSING+yes}")).toBe("");
        expect(output("${#FILE}", { FILE: "report.tar.gz" })).toBe("13");
        expect(output("${FILE#*.}", { FILE: "report.tar.gz" })).toBe("tar.gz");
        expect(output("${FILE##*.}", { FILE: "report.tar.gz" })).toBe("gz");
        expect(output("${FILE%.*}", { FILE: "report.tar.gz" })).toBe("report.tar");
        expect(output("${FILE%%.*}", { FILE: "report.tar.gz" })).toBe("report");
        expect(output("${WORD:1:3}", { WORD: "hello" })).toBe("ell");
        expect(output("${WORD: -2}", { WORD: "hello" })).toBe("lo");
        expect(output("${MISSING:=new}")).toBe("new");
        expect(output("${MISSING:-${NAME}}", { NAME: "Ada" })).toBe("Ada");
        expect(output("$$")).toBe("$");
        expect(output("plain text")).toBe("plain text");
    });

    it("records assignment and error side effects", () => {
        const assigned = frames({ template: "${MISSING:=new}", variables: {} }).at(-1) as VisualFrame;
        expect((assigned.meta["variables"] as Record<string, string>)["MISSING"]).toBe("new");

        const failed = frames({ template: "${MISSING:?boom}", variables: {} }).at(-1) as VisualFrame;
        expect(failed.meta["error"]).toBe("boom");
        expect(failed.meta["output"]).toBe("");
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
