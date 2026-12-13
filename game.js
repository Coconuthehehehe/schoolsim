const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const suspicionEl = document.getElementById("suspicion");
const targetsEl = document.getElementById("targets");

const Config = {
	playerSpeed: 180,
	suspicionDecay: 8,
	suspicionGainNear: 40,
	eliminateRadius: 28,
	viewDistance: 160,
	viewAngleDeg: 90,
	worldWidth: 800,
	worldHeight: 600,
};

function resizeCanvas() {
	const scale = Math.min(window.innerWidth / Config.worldWidth, window.innerHeight / Config.worldHeight);
	canvas.style.width = (Config.worldWidth * scale) + "px";
	canvas.style.height = (Config.worldHeight * scale) + "px";
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

const Keys = {};
window.addEventListener("keydown", e => Keys[e.key.toLowerCase()] = true);
window.addEventListener("keyup", e => Keys[e.key.toLowerCase()] = false);

// Shared movement vector: keyboard and touch joystick both write into this.
const Move = { x: 0, y: 0 };

class Player {
	constructor(x, y) {
		this.x = x;
		this.y = y;
		this.radius = 10;
	}
	update(dt) {
		let dx = Move.x, dy = Move.y;
		if (Keys["w"] || Keys["arrowup"]) dy -= 1;
		if (Keys["s"] || Keys["arrowdown"]) dy += 1;
		if (Keys["a"] || Keys["arrowleft"]) dx -= 1;
		if (Keys["d"] || Keys["arrowright"]) dx += 1;
		const len = Math.hypot(dx, dy) || 1;
		const nx = dx / len, ny = dy / len;
		this.x += nx * Config.playerSpeed * dt;
		this.y += ny * Config.playerSpeed * dt;
		this.x = Math.max(this.radius, Math.min(canvas.width - this.radius, this.x));
		this.y = Math.max(this.radius, Math.min(canvas.height - this.radius, this.y));
	}
	draw() {
		ctx.fillStyle = "#e91e8c";
		ctx.beginPath();
		ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
		ctx.fill();
	}
}

class NPC {
	constructor(x, y, waypoints, isTarget = false) {
		this.x = x;
		this.y = y;
		this.waypoints = waypoints;
		this.waypointIndex = 0;
		this.speed = 60;
		this.isTarget = isTarget;
		this.eliminated = false;
		this.facing = 0;
	}
	update(dt) {
		if (this.eliminated) return;
		const target = this.waypoints[this.waypointIndex];
		const dx = target.x - this.x;
		const dy = target.y - this.y;
		const dist = Math.hypot(dx, dy);
		if (dist < 4) {
			this.waypointIndex = (this.waypointIndex + 1) % this.waypoints.length;
		} else {
			this.facing = Math.atan2(dy, dx);
			this.x += (dx / dist) * this.speed * dt;
			this.y += (dy / dist) * this.speed * dt;
		}
	}
	draw() {
		if (this.eliminated) return;
		ctx.fillStyle = this.isTarget ? "#c62828" : "#546e7a";
		ctx.beginPath();
		ctx.arc(this.x, this.y, 10, 0, Math.PI * 2);
		ctx.fill();
	}
}

function canWitness(npc, player, viewDistance, viewAngleDeg) {
	if (npc.eliminated) return false;
	const dx = player.x - npc.x;
	const dy = player.y - npc.y;
	const dist = Math.hypot(dx, dy);
	if (dist > viewDistance) return false;
	const angleToPlayer = Math.atan2(dy, dx);
	let diff = Math.abs(angleToPlayer - npc.facing);
	diff = Math.min(diff, Math.PI * 2 - diff);
	return diff <= (viewAngleDeg * Math.PI / 180) / 2;
}

function makeLoop(points) {
	return points.map(([x, y]) => ({ x, y }));
}

const player = new Player(400, 500);

const npcs = [
	new NPC(150, 150, makeLoop([[150, 150], [650, 150], [650, 450], [150, 450]])),
	new NPC(300, 300, makeLoop([[300, 300], [500, 300]])),
	new NPC(200, 200, makeLoop([[200, 200]]), true),
	new NPC(600, 400, makeLoop([[600, 400]]), true),
	new NPC(400, 100, makeLoop([[400, 100]]), true),
];

let suspicion = 0;
let eliminatedCount = 0;
let gameOver = false;

function tryEliminate() {
	if (gameOver) return;
	for (const npc of npcs) {
		if (npc.isTarget && !npc.eliminated) {
			const dist = Math.hypot(npc.x - player.x, npc.y - player.y);
			if (dist <= Config.eliminateRadius) {
				const witnessed = npcs.some(w => w !== npc && canWitness(w, player, Config.viewDistance, Config.viewAngleDeg));
				if (!witnessed) {
					npc.eliminated = true;
					eliminatedCount++;
					targetsEl.textContent = eliminatedCount;
				} else {
					suspicion = Math.min(100, suspicion + 25);
				}
			}
		}
	}
}

window.addEventListener("keydown", e => {
	if (e.key.toLowerCase() === "e") tryEliminate();
});

// --- Touch controls: joystick (left half) + eliminate button (right side) ---
let joystickTouchId = null;
let joystickOrigin = { x: 0, y: 0 };
const joystickMaxRadius = 50;

const touchUi = document.getElementById("touch-ui");
const joystickBase = document.getElementById("joystick-base");
const joystickStick = document.getElementById("joystick-stick");
const eliminateBtn = document.getElementById("eliminate-btn");

function setJoystickVisual(dx, dy) {
	joystickBase.style.left = joystickOrigin.x + "px";
	joystickBase.style.top = joystickOrigin.y + "px";
	joystickBase.style.display = "block";
	joystickStick.style.left = (joystickOrigin.x + dx) + "px";
	joystickStick.style.top = (joystickOrigin.y + dy) + "px";
	joystickStick.style.display = "block";
}

function hideJoystickVisual() {
	joystickBase.style.display = "none";
	joystickStick.style.display = "none";
}

touchUi.addEventListener("touchstart", e => {
	for (const touch of e.changedTouches) {
		if (touch.clientX < window.innerWidth / 2 && joystickTouchId === null) {
			joystickTouchId = touch.identifier;
			joystickOrigin = { x: touch.clientX, y: touch.clientY };
			setJoystickVisual(0, 0);
		}
	}
}, { passive: true });

touchUi.addEventListener("touchmove", e => {
	for (const touch of e.changedTouches) {
		if (touch.identifier === joystickTouchId) {
			let dx = touch.clientX - joystickOrigin.x;
			let dy = touch.clientY - joystickOrigin.y;
			const dist = Math.hypot(dx, dy);
			if (dist > joystickMaxRadius) {
				dx = (dx / dist) * joystickMaxRadius;
				dy = (dy / dist) * joystickMaxRadius;
			}
			setJoystickVisual(dx, dy);
			Move.x = dx / joystickMaxRadius;
			Move.y = dy / joystickMaxRadius;
		}
	}
}, { passive: true });

function endJoystickTouch(e) {
	for (const touch of e.changedTouches) {
		if (touch.identifier === joystickTouchId) {
			joystickTouchId = null;
			Move.x = 0;
			Move.y = 0;
			hideJoystickVisual();
		}
	}
}
touchUi.addEventListener("touchend", endJoystickTouch, { passive: true });
touchUi.addEventListener("touchcancel", endJoystickTouch, { passive: true });

eliminateBtn.addEventListener("touchstart", e => {
	e.preventDefault();
	tryEliminate();
}, { passive: false });

// --- Main loop ---
let lastTime = performance.now();
function loop(now) {
	const dt = Math.min(0.05, (now - lastTime) / 1000);
	lastTime = now;

	if (!gameOver) {
		player.update(dt);
		for (const npc of npcs) npc.update(dt);

		const seen = npcs.some(npc => canWitness(npc, player, Config.viewDistance, Config.viewAngleDeg));
		suspicion += (seen ? Config.suspicionGainNear : -Config.suspicionDecay) * dt;
		suspicion = Math.max(0, Math.min(100, suspicion));
		suspicionEl.textContent = Math.round(suspicion);

		if (suspicion >= 100) gameOver = true;
	}

	ctx.clearRect(0, 0, canvas.width, canvas.height);

	for (const npc of npcs) {
		if (npc.eliminated) continue;
		ctx.save();
		ctx.translate(npc.x, npc.y);
		ctx.rotate(npc.facing);
		ctx.fillStyle = "rgba(255, 235, 59, 0.25)";
		ctx.beginPath();
		ctx.moveTo(0, 0);
		ctx.arc(0, 0, Config.viewDistance, -Config.viewAngleDeg * Math.PI / 360, Config.viewAngleDeg * Math.PI / 360);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
	}

	for (const npc of npcs) npc.draw();
	player.draw();

	if (gameOver) {
		ctx.fillStyle = "rgba(0,0,0,0.6)";
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.fillStyle = "#fff";
		ctx.font = "32px sans-serif";
		ctx.textAlign = "center";
		ctx.fillText("Caught! Suspicion maxed out.", canvas.width / 2, canvas.height / 2);
	} else if (eliminatedCount >= 3) {
		ctx.fillStyle = "rgba(0,0,0,0.6)";
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.fillStyle = "#fff";
		ctx.font = "32px sans-serif";
		ctx.textAlign = "center";
		ctx.fillText("All targets eliminated. You win!", canvas.width / 2, canvas.height / 2);
	}

	requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
