import { describe, expect, it } from "vitest";
import mod from "./sparql-query-parsing";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function last(input: unknown = mod.defaultInput): VisualFrame {
    const list = frames(input);
    return list[list.length - 1] as VisualFrame;
}

interface Oracle {
    projection: string[];
    triples: number;
    filters: number;
}

/** Independent oracle: regex the SELECT list, count periods, count FILTER keywords. */
function oracle(query: string): Oracle {
    const projection = [...(/SELECT\s+(.*?)\s+WHERE/i.exec(query)?.[1] ?? "").matchAll(/\?(\w+)/g)].map(
        (match) => match[1] as string,
    );
    const body = /\{(.*)\}/s.exec(query)?.[1] ?? "";
    const filters = (body.match(/FILTER/gi) ?? []).length;
    const withoutFilters = body
        .replace(/<[^>]*>/g, "IRI")
        .replace(/FILTER\s*\([^)]*\)/gi, "");
    const triples = withoutFilters
        .split(".")
        .map((part) => part.trim())
        .filter((part) => part.length > 0).length;
    return { projection, triples, filters };
}

describe("SPARQL Query Parsing", () => {
    it("matches an independent reading of the default query", () => {
        const final = last();
        const expected = oracle((mod.defaultInput as { query: string }).query);
        expect(final.meta["valid"]).toBe(true);
        expect(final.meta["projection"]).toEqual(expected.projection);
        expect(final.meta["triples"]).toBe(expected.triples);
        expect(final.meta["filters"]).toBe(expected.filters);
    });

    it("flags a projected variable that the WHERE clause cannot bind", () => {
        const final = last({ query: "SELECT ?x WHERE { ?s ?p ?o }" });
        expect(final.meta["valid"]).toBe(false);
        expect(final.meta["missing"]).toEqual(["?x"]);
    });

    it("never throws on an incomplete query", () => {
        for (const query of ["", "SELECT ?x WHERE", "PREFIX ex: <http://e/> SELECT * WHERE { ?s ex:p ?o }"]) {
            const list = frames({ query });
            expect(list.length).toBeGreaterThan(0);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        const used = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
