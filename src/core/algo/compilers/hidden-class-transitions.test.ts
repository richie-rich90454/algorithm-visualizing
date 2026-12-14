/** hidden-class-transitions.test.ts - Independent prefix oracle, graph shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./hidden-class-transitions";
import type { VisualFrame } from "@/types";

interface Input {
    objects: string[][];
}

/** Independent oracle: a shape is identified by the dotted property prefix. */
function reference(objects: string[][]): { paths: string[]; shapeCount: number } {
    const prefixes = new Set<string>([""]);
    const paths = objects.map((props) => {
        let path = "";
        for (const prop of props) {
            path = path === "" ? prop : `${path}.${prop}`;
            prefixes.add(path);
        }
        return path;
    });
    return { paths, shapeCount: prefixes.size };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function shapePathsOf(final: VisualFrame): string[] {
    const ids = final.meta["objectShapes"] as string[];
    const table = final.meta["shapePaths"] as Record<string, string>;
    return ids.map((id) => table[id] ?? "?");
}

function checkFrames(input: Input): void {
    const frames = drain(input);
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("node");
            expect(entity.metadata["path"]).toBeTypeOf("string");
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.directed).toBe(true);
        }
    });
}

describe("Hidden Class Transitions", () => {
    it("matches the independent prefix oracle on the default objects", () => {
        const input = mod.defaultInput as Input;
        checkFrames(input);
        const final = drain(input).at(-1)!;
        const expected = reference(input.objects);
        expect(shapePathsOf(final)).toEqual(expected.paths);
        expect(final.meta["shapeCount"]).toBe(expected.shapeCount);
    });

    it("gives equal prefixes the same shape and different orders different shapes", () => {
        const objects = [["a", "b"], ["a", "b"], ["b", "a"], ["a"]];
        const frames = drain({ objects });
        const paths = shapePathsOf(frames.at(-1)!);
        expect(paths[0]).toBe(paths[1]);
        expect(paths[0]).not.toBe(paths[2]);
        expect(paths[3]).toBe("a");
        expect(frames.at(-1)!.meta["shapeCount"]).toBe(reference(objects).shapeCount);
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
