/**
 * svg-path-parsing.test.ts – Independent endpoint check, frame shape,
 * coverage, determinism, and termination for SVG path parsing.
 */
import { describe, expect, it } from "vitest";
import mod from "./svg-path-parsing";
import type { VisualFrame } from "@/types";

/** Minimal independent parser for the absolute M, L, H, V, and Z commands. */
function reference(path: string): Array<[number, number]> {
    const tokens = path.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g) ?? [];
    const ends: Array<[number, number]> = [];
    let x = 0;
    let y = 0;
    let startX = 0;
    let startY = 0;
    let command = "";
    let i = 0;
    while (i < tokens.length) {
        const token = tokens[i]!;
        if (/^[A-Za-z]$/.test(token)) {
            command = token;
            i += 1;
            if (command === "Z") {
                x = startX;
                y = startY;
                ends.push([x, y]);
            }
            continue;
        }
        if (command === "M" || command === "L") {
            x = Number(tokens[i]);
            y = Number(tokens[i + 1]);
            i += 2;
            if (command === "M") {
                startX = x;
                startY = y;
            }
        } else if (command === "H") {
            x = Number(tokens[i]);
            i += 1;
        } else if (command === "V") {
            y = Number(tokens[i]);
            i += 1;
        } else if (command === "Z") {
            x = startX;
            y = startY;
            i += 1;
        } else {
            i += 1;
            continue;
        }
        if (command !== "Z") ends.push([x, y]);
        else ends.push([x, y]);
    }
    return ends;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(list: VisualFrame[]): Record<string, unknown> {
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("SVG Path Parsing", () => {
    it("matches the independent parser on absolute M, L, H, V, Z paths", () => {
        const path = "M 10 10 L 90 10 H 50 V 60 Z";
        const meta = finalMeta(frames({ path }));
        const expected = reference(path).flat();
        expect(meta["ends"]).toEqual(expected);
        expect(meta["commands"]).toBe("MLHVZ");
    });

    it("normalizes relative commands to absolute endpoints", () => {
        const relative = finalMeta(frames({ path: "M 5 5 h 10 v 10" }));
        const absolute = finalMeta(frames({ path: "M 5 5 H 15 V 15" }));
        expect(relative["ends"]).toEqual(absolute["ends"]);
    });

    it("records curves and arcs by their endpoints", () => {
        const meta = finalMeta(frames({ path: "M 0 0 C 1 2 3 4 5 6 A 2 2 0 0 1 9 9 Z" }));
        expect(meta["commands"]).toBe("MCAZ");
        expect(meta["ends"]).toEqual([0, 0, 5, 6, 9, 9, 0, 0]);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
