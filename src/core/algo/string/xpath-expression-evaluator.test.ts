/** Hand-computed selections, frame shape, and termination for XPath evaluation. */
import { describe, expect, it } from "vitest";
import mod from "./xpath-expression-evaluator";
import type { VisualFrame } from "@/types";

function frames(expression: string): VisualFrame[] {
    return [...mod.run({ expression })];
}

function result(expression: string): string[] {
    const list = frames(expression);
    return (list[list.length - 1]?.meta["result"] as string[]) ?? [];
}

function checkShape(list: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("XPath expression evaluator", () => {
    it("selects element children", () => {
        expect(result("/bookstore/book/title")).toEqual(['title("Speech")', 'title("Advanced XPath")']);
        expect(result("/bookstore/*/title")).toEqual(['title("Speech")', 'title("Advanced XPath")']);
    });

    it("filters with comparison predicates", () => {
        expect(result("/bookstore/book[price>30]/title")).toEqual(['title("Advanced XPath")']);
        expect(result("/bookstore/book[price<30]/price")).toEqual(['price("29.99")']);
    });

    it("filters with position, attribute, and function predicates", () => {
        expect(result("/bookstore/book[2]/title")).toEqual(['title("Advanced XPath")']);
        expect(result('/bookstore/book[@id="b2"]/price')).toEqual(['price("49.95")']);
        expect(result("/bookstore/book[position()=1]/title")).toEqual(['title("Speech")']);
        expect(result("//price[last()]")).toEqual(['price("49.95")']);
    });

    it("expands the descendant axis", () => {
        expect(result("//title")).toEqual(['title("Speech")', 'title("Advanced XPath")']);
        expect(result("//book/price")).toEqual(['price("29.99")', 'price("49.95")']);
    });

    it("selects text and attribute nodes", () => {
        expect(result("//title/text()")).toEqual(['text("Speech")', 'text("Advanced XPath")']);
        expect(result("/bookstore/book[1]/@id")).toEqual(['@id="b1"']);
        expect(result("//book/@id")).toEqual(['@id="b1"', '@id="b2"']);
    });

    it("supports parent and self steps", () => {
        expect(result("/bookstore/book[1]/title/..")).toEqual(["book"]);
        expect(result("/bookstore/book[1]/.")).toEqual(["book"]);
    });

    it("reports malformed expressions without throwing", () => {
        for (const bad of ["", "//", "book[", "@", "book[]", "book[price>"]) {
            const list = frames(bad);
            expect(list.length).toBeGreaterThan(0);
            expect(list[list.length - 1]?.meta["valid"]).toBe(false);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("has well-shaped frames and terminates", () => {
        const list = [...mod.run(mod.defaultInput)];
        checkShape(list);
        expect(list[list.length - 1]?.meta["result"]).toEqual(['title("Advanced XPath")']);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(list.length);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
