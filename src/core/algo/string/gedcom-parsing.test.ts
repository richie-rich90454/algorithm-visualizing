/** GEDCOM forest checked against an independent line-splitting parser. */
import { describe, expect, it } from "vitest";
import mod from "./gedcom-parsing";
import type { VisualFrame } from "@/types";

interface Node {
    tag: string;
    value: string;
    xref: string | null;
    children: Node[];
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent oracle written with split-based tokenizing instead of a regex. */
function referenceParse(text: string): Node[] {
    const roots: Node[] = [];
    const path: Node[] = [];
    for (const raw of text.split(/\r?\n/)) {
        if (!raw.trim()) continue;
        const parts = raw.trim().split(/\s+/);
        const level = Number.parseInt(parts[0] ?? "0", 10) || 0;
        let index = 1;
        let xref: string | null = null;
        const maybeXref = parts[index];
        if (maybeXref && maybeXref.startsWith("@") && maybeXref.endsWith("@")) {
            xref = maybeXref.slice(1, -1);
            index += 1;
        }
        const tag = (parts[index] ?? "").toUpperCase();
        index += 1;
        const value = parts.slice(index).join(" ");

        if (tag === "CONT" || tag === "CONC") {
            if (level > 0 && path[level - 1]) {
                (path[level - 1] as Node).value += (tag === "CONT" ? "\n" : "") + value;
                path.length = level;
            }
            continue;
        }

        const node: Node = { tag, value, xref, children: [] };
        const effective = level === 0 ? 0 : Math.min(level, path.length);
        const parent = effective > 0 ? path[effective - 1] : undefined;
        if (parent) parent.children.push(node);
        else roots.push(node);
        path[effective] = node;
        path.length = effective + 1;
    }
    return roots;
}

function project(nodes: Node[]): unknown[] {
    return nodes.map((node) => ({
        tag: node.tag,
        value: node.value,
        xref: node.xref,
        children: project(node.children),
    }));
}

describe("GEDCOM Parsing", () => {
    const samples = [
        (mod.defaultInput as { text: string }).text,
        "0 @R1@ ROOT\n1 CHILD one\n2 CONT two\n2 CONC -tail\n1 OTHER x\n0 SECOND\n1 NOTE deep\n5 JUMP\n",
        "0 A\n5 B\n2 C\n1 D",
    ];

    for (const [index, text] of samples.entries()) {
        it(`builds the expected forest for sample ${index}`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames, index === 0);
            const forest = frames[frames.length - 1]?.meta.forest as unknown as Node[];
            expect(project(forest)).toEqual(project(referenceParse(text)));
        });
    }

    it("keeps the continuation merged into its parent value", () => {
        const frames = [...mod.run({ text: "0 NOTE one\n1 CONT two\n0 END" })];
        const forest = frames[frames.length - 1]?.meta.forest as unknown as Node[];
        expect(forest[0]?.value).toBe("one\ntwo");
        expect(forest).toHaveLength(2);
    });

    it("does not throw on malformed input", () => {
        const frames = [...mod.run({ text: "junk\n-1 X\n@@@\n2 CONT orphan" })];
        checkFrames(frames, false);
        expect(frames.length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(JSON.stringify(second[second.length - 1]?.meta)).toBe(JSON.stringify(first[first.length - 1]?.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
