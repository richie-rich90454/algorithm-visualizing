import { describe, expect, it } from "vitest";
import mod from "./wkt-geometry-parsing";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function last(input: unknown = mod.defaultInput): VisualFrame {
    const list = frames(input);
    return list[list.length - 1] as VisualFrame;
}

/** Independent oracle: pull every number out and pair them in order. */
function oraclePoints(wkt: string): Array<[number, number]> {
    const numbers = (wkt.match(/[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []).map(Number);
    const points: Array<[number, number]> = [];
    for (let i = 0; i + 1 < numbers.length; i += 2)
        points.push([numbers[i] as number, numbers[i + 1] as number]);
    return points;
}

/** Independent oracle: count ring groups by counting the nested opening parentheses. */
function oracleRings(wkt: string): number {
    if (!/^\s*POLYGON/i.test(wkt)) return 1;
    return Math.max(1, (wkt.match(/\(/g) ?? []).length - 1);
}

describe("Well-Known Text Geometry Parsing", () => {
    it("parses the default polygon and reports a closed ring", () => {
        const final = last();
        const wkt = (mod.defaultInput as { wkt: string }).wkt;
        const points = oraclePoints(wkt);
        expect(final.meta["type"]).toBe("POLYGON");
        expect(final.meta["valid"]).toBe(true);
        expect(final.meta["closed"]).toBe(true);
        expect(final.meta["ringSizes"]).toEqual([points.length]);
        expect(oracleRings(wkt)).toBe(1);
        expect(points[0]).toEqual(points[points.length - 1]);
    });

    it("parses a point and a line string", () => {
        const point = last({ wkt: "POINT (3 4)" });
        expect(point.meta["type"]).toBe("POINT");
        expect(point.meta["ringSizes"]).toEqual([1]);
        const line = last({ wkt: "LINESTRING (0 0, 1 1, 2 4)" });
        expect(line.meta["type"]).toBe("LINESTRING");
        expect(line.meta["ringSizes"]).toEqual([3]);
    });

    it("accepts both legal MULTIPOINT forms", () => {
        const flat = last({ wkt: "MULTIPOINT (10 40, 40 30)" });
        expect(flat.meta["type"]).toBe("MULTIPOINT");
        expect(flat.meta["valid"]).toBe(true);
        expect(flat.meta["ringSizes"]).toEqual([1, 1]);
        const nested = last({ wkt: "MULTIPOINT ((10 40), (40 30))" });
        expect(nested.meta["valid"]).toBe(true);
        expect(nested.meta["ringSizes"]).toEqual([1, 1]);
    });

    it("flags an open polygon ring", () => {
        const final = last({ wkt: "POLYGON ((0 0, 4 0, 4 4, 0 4))" });
        expect(final.meta["closed"]).toBe(false);
        expect(final.meta["valid"]).toBe(false);
    });

    it("never throws on malformed input", () => {
        for (const wkt of ["", "POLYGON ((", "POINT", "BLOB (1 2)"]) {
            const list = frames({ wkt });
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
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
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
