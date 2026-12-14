// Which quote belongs to which day. Everything here depends only on the date and the quotes, so the same vault
// shows the same quote all day, on every device, with nothing saved. No Obsidian imports here.

/** A stable 53-bit hash of a string (cyrb53). */
export function hash(str: string): number {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let i = 0; i < str.length; i++) {
		const ch = str.charCodeAt(i);
		h1 = Math.imul(h1 ^ ch, 2654435761);
		h2 = Math.imul(h2 ^ ch, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** "2026-12-25" -> whole days since 1970-01-01. Returns NaN for anything that isn't a real date. */
export function dayNumber(date: string): number {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
	if (!m) return NaN;
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const t = Date.UTC(y, mo - 1, d);
	const back = new Date(t);
	if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return NaN;
	return Math.round(t / 86400000);
}

/** The keys shuffled for one trip through all of them. The same keys and seed always give the same order. */
export function shuffled(keys: string[], seed: string): string[] {
	return [...new Set(keys)]
		.map((k) => [hash(seed + "|" + k), k] as const)
		.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
		.map((x) => x[1]);
}

function cycleOrder(keys: string[], cycle: number): string[] {
	const order = shuffled(keys, "cycle " + cycle);
	// Never the same quote two days running where one trip ends and the next begins.
	if (order.length > 2) {
		const before = shuffled(keys, "cycle " + (cycle - 1));
		if (before[before.length - 1] === order[0]) [order[0], order[1]] = [order[1], order[0]];
	}
	return order;
}

/**
 * One quote a day, going through every quote once before any comes round again. Each trip is in a new order.
 */
export function cyclePick(keys: string[], day: number): string | null {
	const n = new Set(keys).size;
	if (n === 0 || !Number.isFinite(day)) return null;
	const i = ((day % n) + n) % n;
	if (n <= 2) return [...new Set(keys)].sort()[i];
	return cycleOrder(keys, Math.floor(day / n))[i];
}

/**
 * The quote for a date. `mikes` are the quotes that came with the plugin, `mine` the reader's own that aren't
 * among them. Each day belongs to one group or the other, in proportion to their sizes, and each group goes
 * through its own quotes in turn. So Mike's quotes fall on the same days whatever else is in the vault, and a
 * new quote of your own changes almost nothing about them.
 */
export function dailyPick(mine: string[], mikes: string[], date: string): string | null {
	const day = dayNumber(date);
	if (!Number.isFinite(day)) return null;
	const a = new Set(mine).size;
	const b = new Set(mikes).size;
	if (a + b === 0) return null;
	if (a === 0) return cyclePick(mikes, day);
	if (b === 0) return cyclePick(mine, day);
	const share = hash("whose day " + date) / 9007199254740992;
	return share < a / (a + b) ? cyclePick(mine, day) : cyclePick(mikes, day);
}

/** The order "Another quote" walks through on a given day: every other quote once, then round again. */
export function browseOrder(keys: string[], date: string, todays: string | null): string[] {
	return shuffled(keys, "browse " + date).filter((k) => k !== todays);
}
