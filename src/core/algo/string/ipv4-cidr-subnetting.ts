/**
 * ipv4-cidr-subnetting.ts - Parse an IPv4 address with a CIDR prefix.
 *
 * Four dotted octets are packed into a 32-bit integer. The prefix length builds
 * a mask whose high bits are one, the network address is the address AND the
 * mask, and the broadcast address fills the remaining host bits with ones. The
 * usable host range lies between them.
 *
 *   Time:  O(1), at most 32 bits
 *   Space: O(1) beyond the emitted frames
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_ADDRESS = "192.168.1.130";
const DEFAULT_PREFIX = 26;

/** Parse dotted decimal into four octets, or null when the text is invalid. */
function parseAddress(text: string): number[] | null {
    const parts = text.trim().split(".");
    if (parts.length !== 4) return null;
    const octets: number[] = [];
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part)) return null;
        const value = Number(part);
        if (value > 255) return null;
        octets.push(value);
    }
    return octets;
}

function dotted(value: number): string {
    return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join(".");
}

function bits(value: number): string {
    return (value >>> 0).toString(2).padStart(32, "0");
}

function makeBits(
    address: number,
    mask: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const addressBits = bits(address);
    const maskBits = bits(mask);
    return addressBits.split("").map((bit, index) => ({
        id: `bit-${index}`,
        type: "cell" as const,
        label: bit,
        value: Number(bit),
        state: states.get(index) ?? (maskBits[index] === "1" ? "visited" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, octet: Math.floor(index / 8), bit: Number(bit), network: maskBits[index] === "1" },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { address?: string; prefix?: number } | null) ?? {};
    const parsed =
        typeof task.address === "string" ? parseAddress(task.address) : parseAddress(DEFAULT_ADDRESS);
    const octets = parsed ?? (parseAddress(DEFAULT_ADDRESS) as number[]);
    const requestedPrefix =
        typeof task.prefix === "number" && Number.isFinite(task.prefix)
            ? Math.trunc(task.prefix)
            : DEFAULT_PREFIX;
    const prefix = Math.max(0, Math.min(32, requestedPrefix));

    const address = ((octets[0]! << 24) | (octets[1]! << 16) | (octets[2]! << 8) | octets[3]!) >>> 0;
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    const network = (address & mask) >>> 0;
    const broadcast = (network | (~mask >>> 0)) >>> 0;
    const size = 2 ** (32 - prefix);
    const hosts = prefix === 32 ? 1 : prefix === 31 ? 2 : size - 2;

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBits(address, mask, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { address: dotted(address), prefix, mask: dotted(mask), ...meta },
    });

    yield frame(new Map(), `Parse ${dotted(address)}/${prefix} into four octets.`, 0, {
        octets: octets.slice(),
    });
    step += 1;

    yield frame(new Map(), `Pack the octets into the 32-bit value ${address}.`, 1, {
        packed: address,
        binary: bits(address),
    });
    step += 1;

    yield frame(new Map(), `A /${prefix} mask keeps ${prefix} network bit(s) and clears ${32 - prefix}.`, 2, {
        maskValue: mask,
        maskBinary: bits(mask),
    });
    step += 1;

    const networkStates = new Map<number, EntityState>();
    for (let i = 0; i < 32; i += 1) networkStates.set(i, i < prefix ? "sorted" : "idle");
    yield frame(networkStates, `Network address = address AND mask = ${dotted(network)}.`, 3, {
        network: dotted(network),
        networkValue: network,
    });
    step += 1;

    yield frame(networkStates, `Broadcast address = network OR the inverted mask = ${dotted(broadcast)}.`, 4, {
        network: dotted(network),
        broadcast: dotted(broadcast),
        broadcastValue: broadcast,
    });
    step += 1;

    const first = prefix >= 31 ? network : network + 1;
    const last = prefix >= 31 ? broadcast : broadcast - 1;
    yield frame(networkStates, `Usable hosts run from ${dotted(first)} to ${dotted(last)}.`, 5, {
        network: dotted(network),
        broadcast: dotted(broadcast),
        firstHost: dotted(first),
        lastHost: dotted(last),
    });
    step += 1;

    yield frame(
        networkStates,
        `The /${prefix} block has ${size} address(es) and ${hosts} usable host(s).`,
        6,
        {
            network: dotted(network),
            broadcast: dotted(broadcast),
            size,
            hosts,
            special: prefix >= 31,
        },
    );
}

const module: AlgorithmModule = {
    id: "ipv4-cidr-subnetting",
    name: "IPv4 CIDR Subnetting",
    category: "string",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { address: DEFAULT_ADDRESS, prefix: DEFAULT_PREFIX },
    visualType: "grid",
    run,
    pseudocode: [
        "split the address into four octets, each from 0 to 255",
        "pack the octets into a 32-bit integer",
        "build the mask with the prefix's leftmost bits set",
        "network address = address AND mask",
        "broadcast address = network OR the complement of the mask",
        "host range = network + 1 through broadcast - 1",
        "return the block with its usable host count",
    ],
    education: {
        intuition:
            "An IPv4 address is 32 bits written as four decimal octets. A CIDR prefix says how many leading bits identify the network: the rest are host bits. Masking the address with those leading ones gives the network address, filling the host bits with ones gives the broadcast address, and everything between them is usable by hosts.",
        invariants: [
            "The mask has exactly the first prefix bits set, so address AND mask never changes a network bit.",
            "The network address is at most the original address, which is at most the broadcast address.",
            "Network plus broadcast share every network bit and differ in every host bit.",
        ],
        correctness:
            "Packing the octets into a 32-bit word is a bijection with dotted decimal, so the integer represents exactly the written address. The mask selects precisely the prefix bits, so the AND result is the unique address with the same network bits and all host bits zero. OR-ing the inverted mask sets every host bit, giving the largest address in the block. Every address in the block lies between them by construction.",
        complexityRationale:
            "There are always 32 bits and four octets, so every step does a constant amount of work regardless of the input values. Space beyond the frames is constant.",
        uses: [
            "Planning subnets and address ranges",
            "Firewall and routing table configuration",
            "Teaching bit masking on a concrete example",
        ],
        references: [
            "Fuller and Li, RFC 4632: Classless Inter-domain Routing (CIDR), 2006",
            "Tanenbaum and Wetherall, Computer Networks, 5th edition, Chapter 5",
        ],
        workedExample:
            "For 192.168.1.130/26 the mask is 255.255.255.192, the network is 192.168.1.128, the broadcast is 192.168.1.191, and the 62 usable hosts run from 192.168.1.129 to 192.168.1.190.",
    },
};

export default module;
