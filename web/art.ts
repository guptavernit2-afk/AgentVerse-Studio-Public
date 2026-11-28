import { stations } from "../src/town-types.ts";
export const W = 480,
	H = 255;
type Brush = CanvasRenderingContext2D;
function brush(el: HTMLCanvasElement): Brush {
	const c = el.getContext("2d");
	if (!c) throw Error("Canvas drawing unavailable");
	return c;
}
function box(
	c: Brush,
	x: number,
	y: number,
	w: number,
	h: number,
	color: string,
) {
	c.fillStyle = color;
	c.fillRect(Math.round(x), Math.round(y), w, h);
}
function poly(c: Brush, points: [number, number][], color: string) {
	c.fillStyle = color;
	c.beginPath();
	for (const [i, p] of points.entries()) {
		if (i === 0) c.moveTo(p[0], p[1]);
		else c.lineTo(p[0], p[1]);
	}
	c.closePath();
	c.fill();
}
function line(
	c: Brush,
	x: number,
	y: number,
	x2: number,
	y2: number,
	col: string,
	width = 1,
) {
	const steps = Math.max(1, Math.abs(x2 - x), Math.abs(y2 - y));
	for (let i = 0; i <= steps; i++)
		box(
			c,
			x + ((x2 - x) * i) / steps,
			y + ((y2 - y) * i) / steps,
			width,
			width,
			col,
		);
}
function oval(
	c: Brush,
	x: number,
	y: number,
	rx: number,
	ry: number,
	col: string,
) {
	for (let dy = -ry; dy <= ry; dy++) {
		const dx = Math.floor(rx * Math.sqrt(1 - (dy / ry) ** 2));
		box(c, x - dx, y + dy, dx * 2 + 1, 1, col);
	}
}
function make(w: number, h: number) {
	const el = document.createElement("canvas");
	el.width = w;
	el.height = h;
	return el;
}
export function avatar(i: number, walk = 0) {
	const el = make(20, 25),
		c = brush(el);
	const coats = ["#eab45f", "#bf8ae4", "#e58b4f", "#78aee0", "#78c49c"],
		hairs = ["#815535", "#76506d", "#644739", "#434c69", "#496963"],
		skin = ["#f1c094", "#ca9274", "#da9c76", "#e9b78b", "#d19c7e"];
	const coat = coats[i] ?? "#ccaa77",
		hair = hairs[i] ?? "#755f49",
		face = skin[i] ?? "#dbab83",
		ink = "#344049";
	box(c, 5, 20, 4, 4 - walk, ink);
	box(c, 12, 20, 4, 3 + walk, ink);
	box(c, 4, 23 - walk, 5, 2, ink);
	box(c, 12, 22 + walk, 5, 2, ink);
	box(c, 5, 13, 11, 8, ink);
	box(c, 3, 15, 3, 5, ink);
	box(c, 15, 15, 3, 5, ink);
	box(c, 5, 14, 10, 5, coat);
	box(c, 3, 16, 3, 3, coat);
	box(c, 15, 16, 3, 3, coat);
	box(c, 3, 19, 2, 2, face);
	box(c, 16, 19, 2, 2, face);
	box(c, 5, 3, 11, 2, ink);
	box(c, 3, 5, 14, 8, ink);
	box(c, 5, 11, 11, 3, ink);
	box(c, 4, 5, 12, 5, hair);
	box(c, 6, 7, 9, 5, face);
	box(c, 5, 8, 2, 3, face);
	box(c, 8, 9, 1, 2, ink);
	box(c, 13, 9, 1, 2, ink);
	box(c, 9, 12, 4, 1, "#bd8268");
	box(c, 7, 14, 6, 1, "#f6d8a5");
	box(c, 8, 15, 2, 4, "#f5d9b1");
	if (i === 0) {
		box(c, 4, 2, 11, 4, "#415a65");
		box(c, 3, 5, 14, 2, "#344955");
		box(c, 9, 3, 3, 2, "#ffce71");
	}
	if (i === 1) {
		box(c, 3, 3, 12, 3, "#b679c4");
		box(c, 1, 6, 4, 7, "#8b629c");
		box(c, 14, 6, 4, 6, "#9565a4");
		box(c, 6, 5, 4, 2, "#e1aae2");
	}
	if (i === 2) {
		box(c, 5, 2, 9, 2, "#f3ac55");
		box(c, 3, 4, 13, 3, "#e7a44e");
		box(c, 2, 7, 16, 1, "#8d693f");
		box(c, 7, 14, 2, 5, "#365563");
		box(c, 12, 14, 2, 5, "#365563");
		box(c, 7, 18, 7, 3, "#365563");
	}
	if (i === 3) {
		box(c, 5, 1, 8, 3, "#4f7ca2");
		box(c, 3, 4, 12, 3, "#72a0bd");
		box(c, 12, 6, 6, 2, "#476784");
	}
	if (i === 4) {
		box(c, 3, 5, 3, 8, "#779d83");
		box(c, 5, 2, 10, 4, "#b0c8a1");
		box(c, 6, 8, 5, 3, "#47635d");
		box(c, 12, 8, 4, 3, "#47635d");
		box(c, 7, 9, 2, 1, "#c4e1c6");
		box(c, 13, 9, 2, 1, "#c4e1c6");
	}
	return el;
}
export function district() {
	const el = make(W, H),
		c = brush(el);
	let seed = 54763;
	const rand = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
	box(c, 0, 0, W, H, "#247781");
	for (let y = 0; y < H; y += 2)
		for (let x = -10; x < W; x += 16) {
			const v = Math.sin(x * 0.034 + y * 0.15) + Math.cos(y * 0.24 + x * 0.015);
			if (rand() > 0.39)
				box(
					c,
					x + rand() * 10,
					y,
					2 + Math.floor(rand() * 9),
					1,
					v > 0 ? "#368b92" : "#297d86",
				);
		}
	const coast: [number, number][] = [
		[14, 95],
		[27, 84],
		[23, 66],
		[43, 56],
		[48, 39],
		[70, 34],
		[90, 23],
		[132, 26],
		[152, 17],
		[191, 17],
		[205, 11],
		[240, 14],
		[260, 6],
		[297, 12],
		[310, 19],
		[342, 17],
		[356, 25],
		[388, 26],
		[401, 34],
		[421, 35],
		[439, 49],
		[436, 65],
		[459, 77],
		[451, 92],
		[466, 108],
		[461, 124],
		[476, 138],
		[468, 157],
		[451, 169],
		[451, 183],
		[425, 199],
		[399, 202],
		[386, 214],
		[361, 216],
		[347, 226],
		[304, 225],
		[286, 233],
		[251, 225],
		[232, 235],
		[210, 230],
		[183, 235],
		[164, 228],
		[141, 228],
		[124, 217],
		[97, 215],
		[83, 202],
		[57, 199],
		[50, 187],
		[30, 178],
		[33, 162],
		[17, 155],
		[21, 140],
		[9, 130],
		[16, 118],
		[7, 106],
	];
	for (const [dy, color] of [
		[9, "#5db6ad"],
		[7, "#a4d6bd"],
		[5, "#655f51"],
		[3, "#9a8870"],
		[0, "#86aa70"],
	] as const)
		poly(
			c,
			coast.map(([x, y]) => [x, y + dy]),
			color,
		);
	c.save();
	c.clip();
	for (let i = 0; i < 4400; i++) {
		const x = rand() * 480,
			y = rand() * 245;
		box(
			c,
			x,
			y,
			1 + Math.floor(rand() * 4),
			1,
			rand() > 0.6 ? "#94b77a" : "#7ca16b",
		);
	}
	// Flagstones connect all six stations and the waterfront.
	function path(points: [number, number][], width: number) {
		for (const [w, color] of [
			[width + 3, "#789665"],
			[width + 1, "#b3ae88"],
			[width, "#d9c69a"],
		] as const) {
			c.beginPath();
			c.strokeStyle = color;
			c.lineWidth = w;
			c.lineJoin = "round";
			c.lineCap = "round";
			for (const [i, p] of points.entries()) {
				if (i) c.lineTo(...p);
				else c.moveTo(...p);
			}
			c.stroke();
		}
	}
	path(
		[
			[248, 64],
			[248, 119],
			[238, 132],
			[238, 183],
			[252, 199],
			[252, 244],
		],
		13,
	);
	path(
		[
			[122, 98],
			[142, 117],
			[204, 117],
			[228, 135],
			[258, 135],
			[280, 119],
			[346, 119],
			[366, 100],
		],
		12,
	);
	path(
		[
			[136, 177],
			[161, 184],
			[185, 169],
			[221, 169],
			[236, 155],
			[253, 166],
			[295, 166],
			[317, 180],
			[351, 180],
		],
		11,
	);
	for (let i = 0; i < 1400; i++) {
		const x = Math.floor(rand() * W),
			y = Math.floor(rand() * H);
		const rgb = c.getImageData(x, y, 1, 1).data;
		if (rgb[0] === 217)
			box(c, x, y, 2, 1, rand() > 0.5 ? "#c9b78c" : "#ead8ad");
	}
	function fence(x: number, y: number, n: number) {
		box(c, x, y + 2, n * 6, 2, "#7b604a");
		box(c, x, y + 5, n * 6, 1, "#a2835a");
		for (let k = 0; k <= n; k++) {
			box(c, x + k * 6, y, 2, 8, "#776349");
			box(c, x + k * 6, y, 1, 6, "#d4bf8c");
		}
	}
	function rock(x: number, y: number, s: number) {
		poly(
			c,
			[
				[x - s, y],
				[x - s + 2, y - 4],
				[x, y - 6],
				[x + s - 2, y - 4],
				[x + s, y],
				[x + s - 2, y + 2],
				[x - s + 1, y + 2],
			],
			"#677f75",
		);
		box(c, x - s + 3, y - 4, s, 2, "#a2b2a0");
	}
	function pine(x: number, y: number, size: number) {
		c.save();
		c.translate(Math.round(x), Math.round(y));
		c.scale(size, size);
		oval(c, 1, 0, 8, 3, "#728f63");
		box(c, -1, -7, 3, 8, "#715e47");
		for (const [base, w, h] of [
			[-3, 10, 14],
			[-9, 8, 13],
			[-15, 6, 11],
		] as const) {
			const a = base,
				b = w,
				d = h;
			poly(
				c,
				[
					[-b, a - 1],
					[-b + 3, a - 5],
					[-b + 2, a - 5],
					[0, a - d],
					[b - 1, a - 4],
					[b - 3, a - 4],
					[b, a],
					[3, a + 1],
					[-2, a + 2],
				],
				"#355d51",
			);
			poly(
				c,
				[
					[-b + 1, a - 2],
					[0, a - d],
					[2, a - 6],
					[-1, a - 7],
					[-3, a - 3],
				],
				"#557d59",
			);
			box(c, -b + 3, a - 2, 4, 1, "#709260");
		}
		c.restore();
	}
	const trees: [number, number, number][] = [];
	for (let i = 0; i < 330; i++) {
		const x = rand() * 470,
			y = 12 + rand() * 216;
		const boundary = (x - 243) ** 2 / 207 ** 2 + (y - 118) ** 2 / 88 ** 2;
		if (y < 43 || boundary > 0.84 || ((x < 73 || x > 415) && y < 173))
			trees.push([x, y, 0.55 + rand() * 0.62]);
	}
	// Layered orchard crowns provide a deciduous silhouette along the waterfront paths.
	function orchard(x: number, y: number, size: number) {
		c.save();
		c.translate(x, y);
		c.scale(size, size);
		oval(c, 2, 0, 9, 3, "#718c5b");
		box(c, -2, -7, 4, 9, "#705c45");
		box(c, -1, -6, 1, 7, "#a38a5c");
		oval(c, 0, -12, 10, 9, "#406648");
		oval(c, -3, -14, 8, 7, "#659053");
		oval(c, 3, -16, 7, 7, "#7c9e59");
		oval(c, -3, -18, 5, 4, "#92ae65");
		for (let k = 0; k < 7; k++)
			box(
				c,
				((k * 7) % 15) - 8,
				-17 + ((k * 3) % 11),
				2,
				1,
				k % 2 ? "#adc674" : "#52794d",
			);
		c.restore();
	}
	// Garden walls, beds and path lights.
	fence(84, 81, 4);
	fence(151, 86, 5);
	fence(307, 87, 4);
	fence(258, 59, 6);
	fence(82, 172, 5);
	fence(370, 176, 4);
	for (const [x, y] of [
		[192, 109],
		[288, 111],
		[197, 177],
		[283, 175],
		[161, 93],
		[324, 83],
		[87, 185],
		[386, 187],
	] as const) {
		box(c, x, y, 13, 4, "#648b5b");
		for (let n = 0; n < 6; n++) {
			box(c, x + n * 2, y + (n % 2), 1, 2, "#e9c46f");
			box(c, x + n * 2 + 1, y + (n % 2) - 1, 1, 2, "#e99d84");
		}
	}
	for (const [x, y] of [
		[186, 119],
		[291, 121],
		[198, 165],
		[277, 167],
		[239, 89],
	] as const) {
		box(c, x, y - 6, 2, 8, "#6d7561");
		box(c, x - 1, y - 8, 4, 3, "#4e6356");
		box(c, x, y - 7, 2, 2, "#ffde98");
	}
	for (let i = 0; i < 39; i++) {
		const x = rand() * 460,
			y = rand() * 220;
		if (x < 60 || x > 422 || y > 208) rock(x, y, 2 + Math.floor(rand() * 4));
	}
	// Individual structures have shaded tile roofs, lit windows and specialized equipment.
	function house(i: number, x: number, y: number) {
		const palette: [string, string, string][] = [
			["#b95e48", "#d88158", "#f0a975"],
			["#806e99", "#a083ad", "#c6a0bd"],
			["#55798e", "#749aae", "#aac0bd"],
			["#997557", "#bd9262", "#e0b781"],
			["#5f8e78", "#81ac88", "#aac99c"],
		];
		const roof = palette[i];
		if (!roof) throw Error("Unknown station");
		const w = [45, 38, 43, 38, 39][i] ?? 40,
			h = i === 0 ? 24 : 18,
			left = (x - w / 2) | 0,
			top = y - h - 9;
		oval(c, x + 2, y - 1, (w / 2 + 6) | 0, 5, "#6e8e60");
		box(c, left, y - h, w, h, "#ead5a8");
		box(c, left + w - 8, y - h, 8, h, "#bea781");
		box(c, left, y - 3, w, 3, "#897f6a");
		for (let k = 0; k < 4; k++)
			box(c, left + 2 + k * 10, y - h + 2, 2, h - 5, "#bdab88");
		poly(
			c,
			[
				[left - 4, top + 8],
				[left + 4, top - 6],
				[left + w - 5, top - 6],
				[left + w + 4, top + 8],
				[left + w + 2, top + 11],
				[left - 4, top + 11],
			],
			"#655c52",
		);
		poly(
			c,
			[
				[left - 4, top + 7],
				[left + 5, top - 7],
				[left + w - 5, top - 7],
				[left + w + 3, top + 7],
			],
			roof[1],
		);
		for (let row = 0; row < 5; row++) {
			const yy = top - 6 + row * 3,
				edge = 4 - row * 2;
			box(c, left + edge, yy, w - edge * 2, 1, row === 0 ? roof[2] : roof[0]);
			for (
				let xx = left + edge + 2 + (row % 2) * 3;
				xx < left + w - edge - 1;
				xx += 6
			) {
				box(c, xx, yy + 1, 1, 2, roof[0]);
				box(c, xx + 1, yy + 1, 2, 1, roof[2]);
			}
		}
		box(c, left - 4, top + 8, w + 8, 2, roof[0]);
		for (const wx of [left + 4, left + w - 13]) {
			box(c, wx - 1, y - 14, 9, 9, "#856e54");
			box(c, wx, y - 13, 7, 6, "#54808a");
			box(c, wx, y - 13, 3, 2, "#bbd9c8");
			box(c, wx + 3, y - 13, 1, 6, "#ccbd91");
			box(c, wx - 2, y - 6, 10, 2, "#957658");
		}
		box(c, x - 4, y - 11, 8, 11, "#79624e");
		box(c, x - 3, y - 10, 6, 9, "#40605c");
		box(c, x + 1, y - 6, 1, 1, "#e8c886");
		box(c, x - 6, y, 12, 2, "#c7ba9e");
		box(c, x - 7, y + 2, 14, 1, "#a6a18b");
		if (i === 0) {
			box(c, x - 5, top - 14, 10, 14, "#e3cc9e");
			poly(
				c,
				[
					[x - 8, top - 13],
					[x, top - 20],
					[x + 8, top - 13],
				],
				"#825347",
			);
			oval(c, x, top - 8, 3, 3, "#f8e3b6");
			box(c, x, top - 10, 1, 3, "#635e52");
			box(c, x, top - 8, 2, 1, "#635e52");
			box(c, x, top - 30, 1, 11, "#785e4c");
			poly(
				c,
				[
					[x + 1, top - 30],
					[x + 9, top - 28],
					[x + 1, top - 25],
				],
				"#e9a25c",
			);
		}
		if (i === 1) {
			for (let k = 0; k < 6; k++)
				box(c, left + 1 + k * 5, y - 12, 5, 4, k % 2 ? "#d499af" : "#f4dbb1");
		}
		if (i === 2) {
			box(c, left + w - 9, top - 18, 6, 16, "#887c6b");
			box(c, left + w - 10, top - 19, 8, 3, "#655e57");
			box(c, left + w - 8, top - 12, 4, 2, "#b69c7d");
			box(c, left + 5, top - 5, 13, 7, "#415c70");
			for (let k = 0; k < 3; k++)
				box(c, left + 6 + k * 4, top - 4, 3, 4, "#82adc1");
		}
		if (i === 3) {
			box(c, left - 9, y - 8, 7, 8, "#a78359");
			box(c, left - 8, y - 7, 4, 1, "#dbc397");
			box(c, left - 13, y - 5, 6, 5, "#b09367");
		}
		if (i === 4) {
			box(c, x - 10, top - 3, 20, 3, "#63877b");
			oval(c, x, top - 4, 9, 7, "#7ba9a2");
			box(c, x - 6, top - 9, 5, 2, "#b7d5be");
			box(c, x, top - 10, 1, 8, "#577f7e");
		}
	}
	// The design studio has a rooftop atelier, the lab a turbine, the hub a loading deck.
	function annex(i: number, x: number, y: number) {
		if (i === 0) {
			box(c, x - 41, y - 15, 20, 14, "#c8b78d");
			box(c, x - 39, y - 11, 5, 6, "#64929a");
			box(c, x - 30, y - 11, 5, 6, "#64929a");
			poly(
				c,
				[
					[x - 45, y - 15],
					[x - 37, y - 27],
					[x - 17, y - 27],
					[x - 14, y - 15],
				],
				"#ce7758",
			);
			for (let k = 0; k < 4; k++)
				line(
					c,
					x - 42 + k * 2,
					y - 17 - k * 3,
					x - 18,
					y - 17 - k * 3,
					"#ab584a",
				);
		}
		if (i === 1) {
			box(c, x - 27, y - 15, 11, 14, "#ead2a6");
			box(c, x - 26, y - 12, 7, 8, "#7d9a99");
			poly(
				c,
				[
					[x - 29, y - 15],
					[x - 23, y - 25],
					[x - 17, y - 16],
				],
				"#976ca4",
			);
			box(c, x + 15, y - 27, 7, 15, "#dfc79c");
			poly(
				c,
				[
					[x + 12, y - 27],
					[x + 18, y - 38],
					[x + 24, y - 27],
				],
				"#87679c",
			);
			box(c, x + 17, y - 25, 3, 4, "#5e7777");
		}
		if (i === 2) {
			box(c, x + 20, y - 17, 14, 16, "#a1a9a1");
			box(c, x + 20, y - 19, 15, 3, "#637c80");
			for (let k = 0; k < 3; k++) {
				box(c, x + 22, y - 13 + k * 3, 9, 1, "#6a7973");
			}
			box(c, x + 24, y - 33, 3, 14, "#778880");
			for (let k = 0; k < 3; k++) {
				const a = (k * 2 * Math.PI) / 3 - 0.7;
				line(
					c,
					x + 25,
					y - 34,
					x + 25 + Math.round(Math.cos(a) * 10),
					y - 34 + Math.round(Math.sin(a) * 10),
					"#e3d6ac",
					2,
				);
			}
		}
		if (i === 3) {
			box(c, x + 18, y - 13, 11, 12, "#d5b686");
			poly(
				c,
				[
					[x + 15, y - 13],
					[x + 19, y - 21],
					[x + 30, y - 21],
					[x + 32, y - 13],
				],
				"#b88a55",
			);
			box(c, x + 21, y - 11, 6, 9, "#627469");
			box(c, x - 26, y + 1, 58, 3, "#a28863");
			box(c, x - 29, y - 17, 2, 17, "#92764f");
			box(c, x - 29, y - 19, 16, 2, "#ab8754");
			line(c, x - 27, y - 13, x - 21, y - 18, "#8e7753");
			box(c, x - 15, y - 17, 1, 8, "#5f6254");
		}
		if (i === 4) {
			for (const side of [-1, 1]) {
				const sx = x + side * 22;
				box(c, sx - 4, y - 12, 9, 12, "#c9cbbb");
				oval(c, sx, y - 13, 6, 4, "#619184");
				box(c, sx - 2, y - 9, 4, 5, "#6e9da0");
			}
			box(c, x + 13, y - 34, 1, 9, "#647568");
			box(c, x + 10, y - 33, 7, 2, "#95ada0");
		}
	}
	const objects = trees.map(([x, y, s], i) => ({
		y: y,
		draw: () => (i % 4 === 0 ? orchard(x, y, s) : pine(x, y, s)),
	}));
	for (const [x, y] of [
		[81, 100],
		[175, 68],
		[185, 61],
		[299, 72],
		[400, 130],
		[182, 198],
		[297, 206],
		[69, 144],
		[288, 42],
		[196, 89],
	] as const)
		objects.push({ y: y, draw: () => orchard(x, y, 0.78) });
	for (const [x, y] of [
		[88, 137],
		[188, 145],
		[277, 93],
		[311, 201],
		[177, 51],
		[402, 151],
		[65, 118],
		[210, 195],
		[302, 151],
	] as const) {
		for (let n = 0; n < 16; n++) {
			const xx = x + Math.floor(rand() * 12),
				yy = y + Math.floor(rand() * 5);
			box(c, xx, yy, 2, 2, n % 3 ? "#6e965c" : "#e4b869");
			box(c, xx, yy - 1, 1, 2, n % 2 ? "#f1d5a2" : "#d99c91");
		}
	}
	for (const [x, y] of [
		[204, 133],
		[264, 149],
		[217, 85],
		[178, 180],
	] as const) {
		box(c, x, y, 8, 2, "#937758");
		box(c, x, y - 2, 8, 1, "#bd9c6e");
		box(c, x + 1, y + 2, 1, 2, "#6d6754");
		box(c, x + 6, y + 2, 1, 2, "#6d6754");
	}
	for (const [i, s] of stations.entries()) {
		objects.push({
			y: s.y,
			draw: () => {
				c.save();
				c.translate(s.x, s.y);
				c.scale(1.16, 1.15);
				annex(i, 0, 0);
				house(i, 0, 0);
				c.restore();
			},
		});
	}
	for (const o of objects.sort((a, b) => a.y - b.y)) o.draw();
	oval(c, 239, 139, 16, 9, "#a49d82");
	oval(c, 239, 137, 15, 8, "#ddd0ab");
	oval(c, 239, 137, 12, 6, "#568c8c");
	oval(c, 239, 136, 10, 4, "#80b8ae");
	box(c, 237, 129, 4, 8, "#ccbea0");
	oval(c, 239, 129, 6, 2, "#e3d8b8");
	box(c, 238, 125, 2, 4, "#a6d6cb");
	c.restore();
	for (let k = 0; k < 10; k++) {
		box(c, 236, 222 + k * 2, 26, 2, k % 2 ? "#a6815a" : "#c39b6a");
	}
	for (const x of [235, 260])
		for (const y of [220, 234, 242]) {
			box(c, x, y - 3, 3, 7, "#795e49");
			box(c, x, y - 3, 3, 2, "#d9b786");
		}
	// Moored skiff on the eastern slip.
	poly(
		c,
		[
			[267, 234],
			[275, 229],
			[288, 228],
			[287, 232],
			[274, 238],
			[269, 238],
		],
		"#695c50",
	);
	line(c, 270, 235, 285, 229, "#e4bc83", 2);
	line(c, 274, 234, 283, 230, "#a57854", 1);
	return el;
}
