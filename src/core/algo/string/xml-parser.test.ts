/** Parsed-tree checks, malformed input, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./xml-parser";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function lastMeta(text: string): Record<string, unknown> {
    const frames = [...mod.run({ text })];
    checkFrames(frames, false);
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

const DEFAULT = '<root id="1"><item>Hello</item><item>World &amp; more</item><empty/></root>';

describe("XML Parser", () => {
    it("builds the expected element tree", () => {
        const meta = lastMeta(DEFAULT);
        expect(meta["valid"]).toBe(true);
        expect(meta["errorAt"]).toBe(-1);
        expect(meta["elements"]).toBe(4);
        expect(meta["structure"]).toEqual({
            name: "root",
            attributes: { id: "1" },
            text: "",
            children: [
                { name: "item", attributes: {}, text: "Hello", children: [] },
                { name: "item", attributes: {}, text: "World & more", children: [] },
                { name: "empty", attributes: {}, text: "", children: [] },
            ],
        });
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("decodes numeric entities and CDATA", () => {
        const meta = lastMeta("<a>&#65;&#x42;<![CDATA[<raw>]]></a>");
        expect(meta["valid"]).toBe(true);
        expect(meta["structure"]).toEqual({
            name: "a",
            attributes: {},
            text: "AB<raw>",
            children: [],
        });
    });

    it("accepts an XML declaration with comments before and after the root", () => {
        const meta = lastMeta('<?xml version="1.0"?><!-- head --><a>1</a><!-- tail -->');
        expect(meta["valid"]).toBe(true);
        expect(meta["structure"]).toEqual({ name: "a", attributes: {}, text: "1", children: [] });
    });

    it("rejects mismatched, unclosed, and malformed documents", () => {
        for (const text of [
            "<a><b></a></b>",
            "<a>",
            "<a x=1></a>",
            "<a>&bad;</a>",
            '<a x="1></a>',
            "<a><![CDATA[x</a>",
            "<a></a>trailing",
        ]) {
            const meta = lastMeta(text);
            expect(meta["valid"]).toBe(false);
            expect(Number(meta["errorAt"])).toBeGreaterThanOrEqual(0);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
