/** Hand-checked renderings, frame shape, determinism, and termination for Mustache. */
import { describe, expect, it } from "vitest";
import mod from "./mustache-template-rendering";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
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

describe("Mustache Template Rendering", () => {
    it("renders the default template", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last?.meta["output"]).toBe("Hello Ada! [x][y]");
        expect(last?.meta["outputLength"]).toBe("Hello Ada! [x][y]".length);
    });

    it("uses the inverted section when the list is empty", () => {
        const frames = [
            ...mod.run({
                template: "Hello {{name}}! {{#items}}[{{.}}]{{/items}}{{^items}}none{{/items}}",
                data: { name: "Ada", items: [] },
            }),
        ];
        expect(frames[frames.length - 1]?.meta["output"]).toBe("Hello Ada! none");
    });

    it("renders a truthy scalar section once", () => {
        const frames = [...mod.run({ template: "a{{#on}}b{{/on}}c", data: { on: true } })];
        expect(frames[frames.length - 1]?.meta["output"]).toBe("abc");
    });

    it("never leaves a tag in the output", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const output = String(frames[frames.length - 1]?.meta["output"]);
        expect(output.includes("{{")).toBe(false);
        expect(output.includes("}}")).toBe(false);
    });

    it("escapes variable tags but not raw tags", () => {
        const escaped = [...mod.run({ template: "{{x}}", data: { x: "<b>&" } })];
        expect(escaped[escaped.length - 1]?.meta["output"]).toBe("&lt;b&gt;&amp;");
        const raw = [...mod.run({ template: "{{{x}}}", data: { x: "<b>&" } })];
        expect(raw[raw.length - 1]?.meta["output"]).toBe("<b>&");
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((f) => f.meta)).toEqual(first.map((f) => f.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
