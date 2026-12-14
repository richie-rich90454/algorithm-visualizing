/**
 * mark-compact-garbage-collection.ts – Sliding Mark-Compact Collector
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A mark-compact collector reclaims unreachable objects without leaving holes.
 * It runs in three passes:
 *
 *   1. Mark: walk every reference reachable from the roots.
 *   2. Forward: scan the heap in address order and give each live block the
 *      address it will occupy after compaction.
 *   3. Move: rewrite references to the forwarded addresses and slide the live
 *      blocks down, so all free memory ends up in one contiguous tail.
 *
 * Unlike a copying collector it needs no second semispace, and unlike a pure
 * mark-sweep collector it does not fragment the heap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(H) for H heap blocks across mark, forward, and move
 *   Space: O(H) for marks and forwarding addresses
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Heap blocks are cells laid out in address order.
 *   - The block being marked is YELLOW (comparing); marked blocks are GREEN.
 *   - Forwarded and moved blocks are CYAN (path); garbage stays gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Preserves allocation order, which helps locality.
 *   - Requires a pass to update every pointer before the move.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface HeapBlock {
    id: string;
    size: number;
    refs: string[];
}

interface CompactInput {
    heap?: HeapBlock[];
    roots?: string[];
}

const DEFAULT_HEAP: HeapBlock[] = [
    { id: "A", size: 2, refs: ["B", "C"] },
    { id: "B", size: 3, refs: ["D"] },
    { id: "C", size: 1, refs: [] },
    { id: "D", size: 2, refs: ["B"] },
    { id: "E", size: 2, refs: ["F"] },
    { id: "F", size: 1, refs: ["E"] },
];

/**
 * The mark-compact generator.
 *
 * @param input `{ heap, roots }` – heap blocks with sizes and references.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CompactInput | null) ?? {};
    const source = task.heap ?? DEFAULT_HEAP;
    const heap: HeapBlock[] = source.map((block) => ({
        id: block.id,
        size: Math.max(1, Math.floor(block.size)),
        refs: [...block.refs],
    }));
    const roots = task.roots ?? ["A"];
    const index = new Map(heap.map((block) => [block.id, block]));

    const marked = new Set<string>();
    const forwarding = new Map<string, number>();
    const rewritten = new Map<string, string[]>();
    const totalBytes = heap.reduce((sum, block) => sum + block.size, 0);
    let step = 0;

    const addressOf = (id: string): number => {
        let address = 0;
        for (const block of heap) {
            if (block.id === id) {
                return address;
            }
            address += block.size;
        }
        return address;
    };

    const liveBytes = (): number =>
        [...marked].reduce((sum, id) => sum + (index.get(id)?.size ?? 0), 0);

    const snapshot = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: heap.map((block, position) => ({
            id: `block-${block.id}`,
            type: "cell" as const,
            label: forwarding.has(block.id) ? `${block.id}@${forwarding.get(block.id)}` : `${block.id}:${block.size}`,
            value: block.id,
            state: states.get(block.id) ?? (marked.has(block.id) ? "sorted" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                position,
                address: addressOf(block.id),
                size: block.size,
                marked: marked.has(block.id),
                forwarding: forwarding.get(block.id) ?? -1,
            },
        })),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            live: marked.size,
            liveBytes: liveBytes(),
            reclaimedBytes: totalBytes - liveBytes(),
            ...extra,
        },
    });

    yield snapshot(
        `Heap of ${heap.length} blocks (${totalBytes} bytes); roots: ${roots.join(", ")}.`,
        0,
        new Map(),
    );
    step += 1;

    // Mark pass: depth-first walk from the roots.
    const stack = roots.filter((root) => index.has(root));
    while (stack.length > 0) {
        const id = stack.pop() as string;
        if (marked.has(id)) {
            continue;
        }
        marked.add(id);
        yield snapshot(`Mark ${id} reachable from the roots.`, 1, new Map([[id, "comparing"]]));
        step += 1;
        for (const ref of index.get(id)?.refs ?? []) {
            if (index.has(ref) && !marked.has(ref)) {
                stack.push(ref);
            }
        }
    }

    // Forward pass: prefix sums of live block sizes.
    let nextAddress = 0;
    for (const block of heap) {
        if (marked.has(block.id)) {
            forwarding.set(block.id, nextAddress);
            nextAddress += block.size;
        }
    }
    yield snapshot(
        `Assign forwarding addresses: ${marked.size} live blocks pack into ${nextAddress} bytes.`,
        2,
        new Map([...marked].map((id) => [id, "path"])),
    );
    step += 1;

    // Rewrite pass: keep only references to live blocks.
    for (const block of heap) {
        if (marked.has(block.id)) {
            rewritten.set(
                block.id,
                block.refs.filter((ref) => marked.has(ref)),
            );
        }
    }
    const links: MetaValue[] = [...rewritten].flatMap(([from, targets]) =>
        targets.map((to) => ({ from, to })),
    );
    yield snapshot(
        `Rewrite references of live blocks (${links.length} links survive, dangling ones drop).`,
        3,
        new Map([...marked].map((id) => [id, "highlight"])),
        { links },
    );
    step += 1;

    // Move pass: compact in place, preserving allocation order.
    const compacted = heap
        .filter((block) => marked.has(block.id))
        .map((block) => ({
            id: block.id,
            size: block.size,
            refs: [...(rewritten.get(block.id) ?? [])],
        }));
    heap.length = 0;
    heap.push(...compacted);
    yield snapshot(
        `Slide ${compacted.length} live blocks down; the free tail starts at ${nextAddress}.`,
        4,
        new Map([...marked].map((id) => [id, "path"])),
    );
    step += 1;

    yield snapshot(
        `Done: ${liveBytes()} bytes live, ${totalBytes - liveBytes()} bytes reclaimed.`,
        5,
        new Map([...marked].map((id) => [id, "sorted"])),
    );
}

/** The mark-compact module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "First find every object the program can still reach, then compute where each survivor will live once the garbage is squeezed out, fix all pointers to the new addresses, and slide the survivors down. The result is a single compact region of live data followed by one large free area.",
        invariants: [
            "Every block marked in the mark pass is reachable from a root.",
            "Forwarding addresses are nondecreasing and start at zero.",
            "A live block's new address equals the total size of live blocks allocated before it.",
            "After moving, every surviving reference points to a surviving block.",
        ],
        correctness:
            "Reachability from the roots is exactly the set of blocks the mutator can use again, so unmarked blocks are garbage and may be reclaimed. Prefix sums assign distinct, gap-free addresses to the survivors in allocation order. Rewriting each reference through the forwarding table keeps every pointer valid, and copying blocks to those addresses preserves their contents. The free tail is the complement of the live prefix, so no live byte is lost.",
        complexityRationale:
            "Marking touches each reachable block and reference once. Forwarding scans the heap once, rewriting scans live references once, and moving copies each live block once. All passes are linear in the number of blocks and references, H, and the mark set plus forwarding table need O(H) space.",
        uses: [
            "Compacting the old generation in a generational collector",
            "Embedded systems where fragmentation is unacceptable",
            "Real-time heaps that prefer predictable sliding compaction",
            "Managed runtimes with pointer relocation support",
        ],
        references: [
            "Richard Jones, Antony Hosking, and Eliot Moss, The Garbage Collection Handbook, 2011",
            "F. Lockwood Morris, A Time- and Space-Efficient Garbage Compaction Algorithm, Communications of the ACM, 1978",
            "H. B. M. Jonkers, A Fast garbage compaction algorithm, Information Processing Letters, 1979",
        ],
        workedExample:
            "Heap A(2) → B, C; B(3) → D; C(1); D(2) → B; E(2) → F; F(1) → E with root A. Marking reaches A, B, C, D. Forwarding gives A@0, B@2, C@5, D@6, packing 8 live bytes. E and F are unreachable and their 3 bytes become the free tail. C has no references and D still points to B at its new address 2.",
    },
    id: "mark-compact-garbage-collection",
    name: "Mark-Compact Collector",
    category: "data-structures",
    complexity: { time: "O(H)", space: "O(H)" },
    defaultInput: {
        heap: DEFAULT_HEAP,
        roots: ["A"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize heap blocks, roots, and an empty mark set",
        "mark every block reachable from the roots",
        "scan the heap in address order and assign a forwarding address per live block",
        "rewrite references of live blocks to forwarded addresses",
        "slide live blocks down into their forwarding addresses",
        "done: reclaim the unreachable tail and report live and reclaimed bytes",
    ],
};

export default module;
