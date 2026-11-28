import { useEffect, useRef, useState } from "react";
import { Application, Sprite, Texture, SCALE_MODES } from "pixi.js-legacy";
import { Minus, Plus, Scan, Map as MapIcon, Navigation } from "lucide-react";
import { activity, stations, type Town, type Role } from "../src/town-types.ts";
import { avatar, district, W, H } from "./art.ts";
export function Portrait({ index }: { index: number }) {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		ref.current?.getContext("2d")?.drawImage(avatar(index), 0, 0);
	}, [index]);
	return (
		<canvas
			ref={ref}
			width={20}
			height={25}
			aria-label="Pixel portrait"
			role="img"
		/>
	);
}
export function TownMap({
	town,
	select,
	connected,
	paused,
	reduced,
}: {
	town: Town;
	select: (r: Role) => void;
	connected: boolean;
	paused: boolean;
	reduced: boolean;
}) {
	const mount = useRef<HTMLDivElement>(null),
		latest = useRef({ town, connected, paused, reduced, select }),
		[scale, zoom] = useState(1),
		[pan, setPan] = useState({ x: 0, y: 0 }),
		drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
			null,
		);
	latest.current = { town, connected, paused, reduced, select };
	useEffect(() => {
		const el = mount.current;
		if (!el) return;
		const app = new Application({
			width: W,
			height: H,
			forceCanvas: true,
			antialias: false,
			backgroundColor: 0x247781,
		});
		const canvas = app.view as HTMLCanvasElement;
		canvas.setAttribute("aria-hidden", "true");
		el.prepend(canvas);
		const texture = (v: HTMLCanvasElement) => {
			const t = Texture.from(v);
			t.baseTexture.scaleMode = SCALE_MODES.NEAREST;
			return t;
		};
		const land = Sprite.from(texture(district()));
		app.stage.addChild(land);
		const bodies = stations.map((s, i) => {
			const frames = [texture(avatar(i)), texture(avatar(i, 1))] as const,
				sprite = Sprite.from(frames[0]);
			sprite.anchor.set(0.5, 1);
			sprite.scale.set(0.55);
			sprite.x = s.x + 12;
			sprite.y = s.y + 8;
			app.stage.addChild(sprite);
			return {
				sprite,
				frames,
				was: "",
				travel: 1,
				fromX: sprite.x,
				fromY: sprite.y,
			};
		});
		// Hit-test in map coordinates so zoom and device pixel ratio do not change the target.
		let down: { x: number; y: number } | null = null;
		const start = (e: PointerEvent) => {
			down = { x: e.clientX, y: e.clientY };
		};
		const pick = (e: PointerEvent) => {
			const press = down;
			down = null;
			if (!press || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5)
				return;
			const rect = canvas.getBoundingClientRect(),
				x = ((e.clientX - rect.left) * W) / rect.width,
				y = ((e.clientY - rect.top) * H) / rect.height;
			const body = bodies.findIndex(
				(b) =>
					Math.abs(x - b.sprite.x) <= 5 &&
					y <= b.sprite.y &&
					y >= b.sprite.y - 14,
			);
			const station =
				stations[body] ??
				stations.find(
					(s) => Math.abs(x - s.x) < 24 && y > s.y - 34 && y <= s.y + 2,
				);
			if (station) latest.current.select(station.role);
		};
		canvas.addEventListener("pointerdown", start);
		window.addEventListener("pointerup", pick);
		app.ticker.maxFPS = 24;
		app.ticker.add(() => {
			const {
				town: t,
				connected: online,
				paused: hold,
				reduced: reduce,
			} = latest.current;
			const walkers: string[] = [];
			stations.forEach((s, i) => {
				const b = bodies[i];
				if (!b) return;
				const state = activity(t, s.role, online, hold);
				if (!online || hold) {
					b.travel = 1;
					b.was = state;
					b.sprite.texture = b.frames[0];
					return;
				}
				const working = [
					"Assigned",
					"Coding",
					"Testing",
					"Merging",
					"Repairing",
					"Checking",
					"ENROLLED",
				].includes(state);
				if (state !== b.was) {
					const entering =
						working &&
						![
							"Assigned",
							"Coding",
							"Testing",
							"Repairing",
							"Checking",
							"Merging",
						].includes(b.was);
					if (
						entering &&
						b.was &&
						b.was !== "Disconnected" &&
						b.was !== "Paused"
					) {
						b.travel = 0;
						b.fromX = b.sprite.x;
						b.fromY = b.sprite.y;
					}
					b.was = state;
				}
				b.travel = working && !reduce ? Math.min(1, b.travel + 0.026) : 1;
				const waiting = t.tasks.some(
					(k) => k.role === s.role && k.status === "PENDING",
				);
				const destX = waiting ? 225 + i * 6 : s.x + 12,
					destY = waiting ? 150 + (i % 2) * 4 : s.y + 8;
				if (working && b.travel < 1) walkers.push(s.role);
				b.sprite.x = Math.round(b.fromX + (destX - b.fromX) * b.travel);
				b.sprite.y = Math.round(b.fromY + (destY - b.fromY) * b.travel);
				b.sprite.texture =
					b.frames[
						working &&
						!reduce &&
						(b.travel < 1 || state === "Coding" || state === "Testing")
							? Math.floor(performance.now() / 240) % 2 === 1
								? 1
								: 0
							: 0
					];
			});
			canvas.dataset.walking = walkers.join(",");
		});
		return () => {
			canvas.removeEventListener("pointerdown", start);
			window.removeEventListener("pointerup", pick);
			app.destroy(true, { children: true, texture: true, baseTexture: true });
			for (const b of bodies)
				for (const t of b.frames) if (!t.destroyed) t.destroy(true);
		};
	}, []);
	function camera(z: number) {
		zoom(z);
		if (z === 1) setPan({ x: 0, y: 0 });
	}
	return (
		<section className="panel map-panel">
			<header className="panel-head">
				<span>
					<MapIcon size={17} />
					District map
				</span>
				<span className="mono sub">
					<i className="dot mint" />{" "}
					{town.archive
						? "Recorded workspace"
						: connected
							? "Connected"
							: "Offline"}
				</span>
			</header>
			<section
				className="viewport"
				aria-label="Interactive pixel-art harbor campus"
				onPointerDown={(e) => {
					if (e.target instanceof HTMLButtonElement || scale <= 1) return;
					drag.current = { x: e.clientX, y: e.clientY, ox: pan.x, oy: pan.y };
					e.currentTarget.setPointerCapture(e.pointerId);
				}}
				onPointerUp={() => {
					drag.current = null;
				}}
				onPointerMove={(e) => {
					if (!drag.current) return;
					const r = e.currentTarget.getBoundingClientRect(),
						m = (scale - 1) / 2;
					setPan({
						x: Math.max(
							-m * r.width,
							Math.min(
								m * r.width,
								drag.current.ox + e.clientX - drag.current.x,
							),
						),
						y: Math.max(
							-m * r.height,
							Math.min(
								m * r.height,
								drag.current.oy + e.clientY - drag.current.y,
							),
						),
					});
				}}
			>
				<div
					className="art"
					ref={mount}
					style={{
						transform: `translate(${pan.x}px,${pan.y}px) scale(${scale})`,
					}}
				>
					{stations.map((s) => (
						<button
							type="button"
							key={s.role}
							className="placard"
							style={{
								left: (s.x / W) * 100 + "%",
								top: ((s.y + 10) / H) * 100 + "%",
							}}
							aria-label={"Inspect " + s.place}
							onClick={() => select(s.role)}
						>
							<i style={{ background: s.tone }} />
							{s.place}
						</button>
					))}
				</div>
				<div className="compass">
					<Navigation size={12} /> N
				</div>
				<div className="camera">
					<button
						type="button"
						aria-label="Zoom out"
						disabled={scale <= 1}
						onClick={() => camera(Math.max(1, scale - 0.25))}
					>
						<Minus />
					</button>
					<span>{Math.round(scale * 100)}%</span>
					<button
						type="button"
						aria-label="Zoom in"
						disabled={scale >= 2}
						onClick={() => camera(Math.min(2, scale + 0.25))}
					>
						<Plus />
					</button>
					<button
						type="button"
						aria-label="Reset camera"
						onClick={() => camera(1)}
					>
						<Scan />
					</button>
				</div>
			</section>
			<footer className="map-key">
				<span>
					<i className="diamond" /> Station
				</span>
				<span>
					<i className="dot mint" /> Agent
				</span>
				<span className="map-hint">Select a station to inspect</span>
			</footer>
		</section>
	);
}
