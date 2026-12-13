import { describe, expect, it } from "vitest";
import spanningTreeProtocol from "./spanning-tree-protocol";

interface BridgeSpec {
    id: string;
    priority: number;
}

interface LinkSpec {
    a: string;
    b: string;
    cost: number;
}

interface Task {
    bridges: BridgeSpec[];
    links: LinkSpec[];
}

/** Bellman-Ford distances from the root, independent of the module's Dijkstra. */
function distances(root: string, ids: string[], links: LinkSpec[]): Map<string, number> {
    const dist = new Map<string, number>(ids.map((id) => [id, Number.POSITIVE_INFINITY]));
    dist.set(root, 0);
    for (let round = 0; round < ids.length; round += 1) {
        for (const link of links) {
            const da = dist.get(link.a) as number;
            const db = dist.get(link.b) as number;
            if (da + link.cost < db) {
                dist.set(link.b, da + link.cost);
            }
            if (db + link.cost < da) {
                dist.set(link.a, db + link.cost);
            }
        }
    }
    return dist;
}

function expectedForwarding(task: Task): { root: string; links: Set<string> } {
    const ids = task.bridges.map((bridge) => bridge.id);
    const root = [...ids].sort(
        (x, y) =>
            (task.bridges.find((b) => b.id === x)!.priority -
                task.bridges.find((b) => b.id === y)!.priority) || x.localeCompare(y),
    )[0]!;
    const dist = distances(root, ids, task.links);
    const links = new Set<string>();
    for (const id of ids) {
        if (id === root) {
            continue;
        }
        let best: string | null = null;
        for (const link of task.links) {
            const other = link.a === id ? link.b : link.b === id ? link.a : null;
            if (other === null || dist.get(other)! + link.cost !== dist.get(id)) {
                continue;
            }
            if (
                best === null ||
                dist.get(other)! < dist.get(best)! ||
                (dist.get(other)! === dist.get(best)! && other.localeCompare(best) < 0)
            ) {
                best = other;
            }
        }
        expect(best).not.toBeNull();
        const link = task.links.find(
            (l) => (l.a === id && l.b === best) || (l.b === id && l.a === best),
        )!;
        links.add(`${link.a}-${link.b}`);
    }
    return { root, links };
}

function collect() {
    return [...spanningTreeProtocol.run(spanningTreeProtocol.defaultInput)];
}

describe("SpanningTreeProtocol", () => {
    it("elects the same root and forwarding tree as an independent shortest-path oracle", () => {
        const task = spanningTreeProtocol.defaultInput as Task;
        const expected = expectedForwarding(task);
        const last = collect().at(-1)!;
        expect(last.meta.root).toBe(expected.root);
        const actual = new Set(last.meta.forwarding as string[]);
        expect(actual).toEqual(expected.links);
        const blocked = new Set(last.meta.blocked as string[]);
        for (const link of task.links) {
            const key = `${link.a}-${link.b}`;
            expect(actual.has(key) !== blocked.has(key)).toBe(true);
        }
    });

    it("produces a spanning tree of the bridges", () => {
        const task = spanningTreeProtocol.defaultInput as Task;
        const last = collect().at(-1)!;
        const forwarding = last.meta.forwarding as string[];
        expect(forwarding.length).toBe(task.bridges.length - 1);
        const parent = new Map(task.bridges.map((b) => [b.id, b.id]));
        const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!));
        for (const key of forwarding) {
            const [a, b] = key.split("-") as [string, string];
            const ra = find(a);
            const rb = find(b);
            expect(ra).not.toBe(rb);
            parent.set(ra, rb);
        }
        const roots = new Set(task.bridges.map((b) => find(b.id)));
        expect(roots.size).toBe(1);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = spanningTreeProtocol.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
