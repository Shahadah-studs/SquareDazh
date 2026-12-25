// game.js - Part 1 of 4: Constants, State & Player Physics/Renderer

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('scoreDisplay');
const highScoreEl = document.getElementById('highScoreDisplay');
const coinEl = document.getElementById('coinDisplay');
const progressWrap = document.getElementById('progressWrap');
const progressBar = document.getElementById('progressBar');
const progressText = document.getElementById('progressText');

const menuOverlay = document.getElementById('menuOverlay');
const menuTitle = document.getElementById('menuTitle');
const menuSubtitle = document.getElementById('menuSubtitle');
const pauseOverlay = document.getElementById('pauseOverlay');
const editorOverlay = document.getElementById('editorOverlay');

const GRID = 40;
const GROUND_Y = 360;
const CEIL_Y = 40;
const BASE_GRAVITY = 0.85;
const JUMP_FORCE = -13.2;
const PAD_FORCE = -19.2;
const ORB_FORCE = -13.8;
const BASE_SPEED = 7.2;

let gameState = 'START';
let currentMode = 'ENDLESS';
let practiceMode = false;
let showHitboxes = false;

let score = 0;
let attempts = 1;
let frameCount = 0;
let worldX = 0;
let levelEndX = 0;
let shakeTime = 0;
let speedMult = 1.0;
let keys = {};

let obstacles = [];
let particles = [];
let checkpoints = [];
let currentRunGhost = [];
let rngSeed = 1;

function seededRandom() {
    rngSeed = (rngSeed * 16807) % 2147483647;
    return (rngSeed - 1) / 2147483646;
}

function getDailySeed() {
    const d = new Date();
    return Number(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`);
}

const player = {
    x: 110,
    y: GROUND_Y - 40,
    size: 40,
    vy: 0,
    rotation: 0,
    isGrounded: true,
    gravityDir: 1,
    vehicle: 'CUBE',
    trail: [],

    reset() {
        this.y = GROUND_Y - this.size;
        this.vy = 0;
        this.rotation = 0;
        this.isGrounded = true;
        this.gravityDir = 1;
        this.vehicle = 'CUBE';
        this.trail = [];
        speedMult = 1.0;
        SoundFX.setTempo(1.0);
    },

    jump() {
        if (this.vehicle === 'CUBE' && this.isGrounded) {
            this.vy = JUMP_FORCE * this.gravityDir;
            this.isGrounded = false;
            SoundFX.playJump();
            spawnParticles(this.x + 20, this.y + (this.gravityDir === 1 ? 40 : 0), AppState.getSkin().color, 8);
        }
    },

    tryOrbJump() {
        for (let obs of obstacles) {
            if (obs.type === 'ORB' && !obs.used) {
                const dx = (this.x + 20) - (obs.x + 20);
                const dy = (this.y + 20) - (obs.y + 20);
                if (Math.hypot(dx, dy) < 46) {
                    obs.used = true;
                    this.vy = ORB_FORCE * this.gravityDir;
                    this.isGrounded = false;
                    SoundFX.playOrb();
                    spawnParticles(obs.x + 20, obs.y + 20, '#ffd700', 12);
                    return true;
                }
            }
        }
        return false;
    },

    update() {
        const holding = keys['Space'] || keys['ArrowUp'] || keys['MouseDown'];

        if (this.vehicle === 'SHIP') {
            const thrust = holding ? -0.65 : 0.55;
            this.vy += thrust * this.gravityDir;
            this.vy = Math.max(-9, Math.min(9, this.vy));
            this.rotation = this.vy * 3;
        } else {
            if (holding && this.isGrounded) this.jump();
            this.vy += BASE_GRAVITY * this.gravityDir;
            if (!this.isGrounded) {
                this.rotation += 6.5 * this.gravityDir;
            }
        }

        this.y += this.vy;

        if (this.gravityDir === 1) {
            if (this.y + this.size >= GROUND_Y) {
                this.y = GROUND_Y - this.size;
                this.vy = 0;
                this.isGrounded = true;
                if (this.vehicle === 'CUBE') this.rotation = Math.round(this.rotation / 90) * 90;
            }
            if (this.y <= CEIL_Y) {
                this.y = CEIL_Y;
                this.vy = 0;
                if (this.vehicle === 'CUBE') triggerCrash();
            }
        } else {
            if (this.y <= CEIL_Y) {
                this.y = CEIL_Y;
                this.vy = 0;
                this.isGrounded = true;
                if (this.vehicle === 'CUBE') this.rotation = Math.round(this.rotation / 90) * 90;
            }
            if (this.y + this.size >= GROUND_Y) {
                this.y = GROUND_Y - this.size;
                this.vy = 0;
                if (this.vehicle === 'CUBE') triggerCrash();
            }
        }

        if (frameCount % 2 === 0) {
            this.trail.push({ x: this.x, y: this.y, rot: this.rotation, hue: (frameCount * 5) % 360 });
        }
        if (this.trail.length > 10) this.trail.shift();
    },

    draw(overrideX, overrideY, overrideRot, isGhost = false) {
        const skin = AppState.getSkin();
        const trailType = AppState.selectedTrail;

        if (!isGhost) {
            this.trail.forEach((t, i) => {
                ctx.save();
                ctx.translate(t.x + 20, t.y + 20);
                ctx.rotate((t.rot * Math.PI) / 180);
                ctx.globalAlpha = (i / 10) * 0.35;

                if (trailType === 'fire') ctx.fillStyle = i % 2 === 0 ? '#ff4500' : '#ffd700';
                else if (trailType === 'rainbow') ctx.fillStyle = `hsl(${t.hue}, 100%, 55%)`;
                else ctx.fillStyle = skin.color;

                const s = trailType === 'pixel' ? 22 : 36;
                ctx.fillRect(-s / 2, -s / 2, s, s);
                ctx.restore();
            });
        }

        ctx.save();
        ctx.translate(overrideX + 20, overrideY + 20);
        ctx.rotate((overrideRot * Math.PI) / 180);
        if (isGhost) ctx.globalAlpha = 0.28;

        ctx.fillStyle = skin.color;
        ctx.shadowBlur = isGhost ? 0 : 14;
        ctx.shadowColor = skin.color;

        if (this.vehicle === 'SHIP' && !isGhost) {
            ctx.beginPath();
            ctx.moveTo(-20, -12);
            ctx.lineTo(22, 0);
            ctx.lineTo(-20, 14);
            ctx.closePath();
            ctx.fill();
        } else {
            ctx.fillRect(-20, -20, 40, 40);
            ctx.strokeStyle = skin.eye;
            ctx.lineWidth = 3;
            ctx.strokeRect(-16, -16, 32, 32);

            ctx.fillStyle = skin.eye;
            ctx.shadowBlur = 0;
            const face = AppState.selectedFace;
            if (face === 'cyclops') {
                ctx.fillRect(-6, -10, 12, 12);
                ctx.fillRect(-8, 6, 16, 4);
            } else if (face === 'angry') {
                ctx.fillRect(-11, -7, 7, 5);
                ctx.fillRect(4, -7, 7, 5);
                ctx.fillRect(-8, 6, 16, 4);
            } else if (face === 'happy') {
                ctx.fillRect(-10, -9, 6, 6);
                ctx.fillRect(4, -9, 6, 6);
                ctx.fillRect(-9, 3, 18, 6);
            } else {
                ctx.fillRect(-10, -8, 6, 6);
                ctx.fillRect(4, -8, 6, 6);
                ctx.fillRect(-8, 5, 16, 4);
            }
        }
        ctx.restore();
    }
};
// game.js - Part 2 of 4: Spawners, Checkpoints & Game State Lifecycle

function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x, y,
            vx: (Math.random() - 0.5) * 10,
            vy: (Math.random() - 0.5) * 10,
            size: Math.random() * 5 + 3,
            color,
            life: 1.0
        });
    }
}

function buildLevelObjects(levelData) {
    obstacles = [];
    levelData.objects.forEach(o => {
        obstacles.push({
            x: o.gx * GRID,
            y: o.gy * GRID,
            w: GRID,
            h: GRID,
            type: o.type,
            used: false
        });
    });
    levelEndX = levelData.length * GRID;
}

function spawnEndlessChunk(randFn) {
    const patterns = ['SPIKE', 'DOUBLE_SPIKE', 'BLOCK_COIN', 'PAD_TRIPLE', 'ORB_GAP', 'PORTAL_MIX'];
    const pick = patterns[Math.floor(randFn() * patterns.length)];
    const x = canvas.width + 40;

    if (pick === 'SPIKE') {
        obstacles.push({ x, y: GROUND_Y - 40, w: 40, h: 40, type: 'SPIKE' });
    } else if (pick === 'DOUBLE_SPIKE') {
        obstacles.push({ x, y: GROUND_Y - 40, w: 40, h: 40, type: 'SPIKE' });
        obstacles.push({ x: x + 40, y: GROUND_Y - 40, w: 40, h: 40, type: 'SPIKE' });
    } else if (pick === 'BLOCK_COIN') {
        obstacles.push({ x, y: GROUND_Y - 40, w: 40, h: 40, type: 'BLOCK' });
        obstacles.push({ x: x + 40, y: GROUND_Y - 40, w: 40, h: 40, type: 'BLOCK' });
        obstacles.push({ x: x + 40, y: GROUND_Y - 80, w: 40, h: 40, type: 'COIN' });
    } else if (pick === 'PAD_TRIPLE') {
        obstacles.push({ x, y: GROUND_Y - 14, w: 40, h: 14, type: 'PAD' });
        obstacles.push({ x: x + 70, y: GROUND_Y - 40, w: 40, h: 40, type: 'SPIKE' });
        obstacles.push({ x: x + 110, y: GROUND_Y - 40, w: 40, h: 40, type: 'SPIKE' });
        obstacles.push({ x: x + 150, y: GROUND_Y - 40, w: 40, h: 40, type: 'SPIKE' });
    } else if (pick === 'ORB_GAP') {
        obstacles.push({ x: x + 20, y: GROUND_Y - 80, w: 40, h: 40, type: 'ORB' });
        obstacles.push({ x, y: GROUND_Y - 40, w: 40, h: 40, type: 'SPIKE' });
        obstacles.push({ x: x + 40, y: GROUND_Y - 40, w: 40, h: 40, type: 'SPIKE' });
    } else if (pick === 'PORTAL_MIX') {
        const portals = ['PORTAL_SPEED_FAST', 'PORTAL_SPEED_NORM', 'PORTAL_SHIP', 'PORTAL_CUBE'];
        const pType = portals[Math.floor(randFn() * portals.length)];
        obstacles.push({ x, y: GROUND_Y - 80, w: 36, h: 80, type: pType });
    }
}

function dropCheckpoint() {
    if (!practiceMode || gameState !== 'PLAYING') return;
    checkpoints.push({
        worldX,
        frameCount,
        y: player.y,
        vy: player.vy,
        gravityDir: player.gravityDir,
        vehicle: player.vehicle,
        speedMult,
        obstacles: JSON.parse(JSON.stringify(obstacles))
    });
    spawnParticles(player.x + 20, player.y + 20, '#39ff14', 12);
}

function restoreCheckpoint() {
    const cp = checkpoints[checkpoints.length - 1];
    worldX = cp.worldX;
    frameCount = cp.frameCount;
    player.y = cp.y;
    player.vy = cp.vy;
    player.gravityDir = cp.gravityDir;
    player.vehicle = cp.vehicle;
    speedMult = cp.speedMult;
    obstacles = JSON.parse(JSON.stringify(cp.obstacles));
    gameState = 'PLAYING';
    SoundFX.startMusic();
}

function startGame(isRetry = false) {
    if (!isRetry) attempts = 1;
    else attempts++;

    player.reset();
    obstacles = [];
    particles = [];
    checkpoints = [];
    currentRunGhost = [];
    score = 0;
    frameCount = 0;
    worldX = 0;

    if (currentMode === 'DAILY') {
        rngSeed = getDailySeed();
        progressWrap.classList.add('hidden');
    } else if (currentMode === 'ENDLESS') {
        progressWrap.classList.add('hidden');
    } else {
        const lvl = currentMode === 'CUSTOM' ? AppState.customLevel : LEVELS[currentMode];
        buildLevelObjects(lvl);
        progressWrap.classList.remove('hidden');
    }

    document.getElementById('checkpointBtn').classList.toggle('hidden', !practiceMode);
    menuOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    editorOverlay.classList.add('hidden');
    document.getElementById('shareBtn').classList.add('hidden');

    gameState = 'PLAYING';
    SoundFX.startMusic();
}

async function triggerCrash() {
    if (practiceMode && checkpoints.length > 0) {
        shakeTime = 10;
        SoundFX.playCrash();
        restoreCheckpoint();
        return;
    }

    gameState = 'GAMEOVER';
    shakeTime = 16;
    SoundFX.stopMusic();
    SoundFX.playCrash();
    spawnParticles(player.x + 20, player.y + 20, AppState.getSkin().color, 30);

    await AppState.saveGhost(currentMode, currentRunGhost);
    const newBest = await AppState.updateHighScore(score);
    highScoreEl.textContent = `BEST: ${AppState.highScore}`;

    menuTitle.textContent = newBest ? 'NEW RECORD!' : `ATTEMPT ${attempts}`;
    menuSubtitle.textContent = `Score: ${score} • Mode: ${currentMode}`;
    document.getElementById('playBtn').textContent = 'RETRY';
    document.getElementById('shareBtn').classList.remove('hidden');
    menuOverlay.classList.remove('hidden');
}

async function triggerWin() {
    gameState = 'WIN';
    SoundFX.stopMusic();
    SoundFX.playCoin();
    await AppState.saveGhost(currentMode, currentRunGhost);
    await AppState.updateHighScore(score + 100);
    highScoreEl.textContent = `BEST: ${AppState.highScore}`;

    menuTitle.textContent = 'LEVEL COMPLETE!';
    menuSubtitle.textContent = `Completed in ${attempts} attempt(s)!`;
    document.getElementById('playBtn').textContent = 'PLAY AGAIN';
    document.getElementById('shareBtn').classList.remove('hidden');
    menuOverlay.classList.remove('hidden');
}
// game.js - Part 3 of 4: Collisions, Update Loop & Canvas Renderer

function checkCollisions() {
    const pBox = { x: player.x + 7, y: player.y + 7, w: 26, h: 26 };

    for (let obs of obstacles) {
        if (obs.x > canvas.width + 80 || obs.x + obs.w < -80) continue;
        if (obs.type === 'ORB') continue;

        if (
            pBox.x < obs.x + obs.w &&
            pBox.x + pBox.w > obs.x &&
            pBox.y < obs.y + obs.h &&
            pBox.y + pBox.h > obs.y
        ) {
            if (obs.type === 'PAD') {
                player.vy = PAD_FORCE * player.gravityDir;
                player.isGrounded = false;
                SoundFX.playPad();
                spawnParticles(obs.x + 20, obs.y, '#ffd700', 12);
            } else if (obs.type === 'COIN' && !obs.used) {
                obs.used = true;
                SoundFX.playCoin();
                AppState.addCoin();
                coinEl.textContent = `🪙 ${AppState.coins}`;
                spawnParticles(obs.x + 20, obs.y + 20, '#ffd700', 15);
            } else if (obs.type === 'PORTAL_GRAV_FLIP' && !obs.used) {
                obs.used = true;
                player.gravityDir = -1;
                player.isGrounded = false;
                SoundFX.playPortal();
            } else if (obs.type === 'PORTAL_GRAV_NORM' && !obs.used) {
                obs.used = true;
                player.gravityDir = 1;
                player.isGrounded = false;
                SoundFX.playPortal();
            } else if (obs.type === 'PORTAL_SHIP' && !obs.used) {
                obs.used = true;
                player.vehicle = 'SHIP';
                SoundFX.playPortal();
            } else if (obs.type === 'PORTAL_CUBE' && !obs.used) {
                obs.used = true;
                player.vehicle = 'CUBE';
                SoundFX.playPortal();
            } else if (obs.type === 'PORTAL_SPEED_FAST' && !obs.used) {
                obs.used = true;
                speedMult = 1.35;
                SoundFX.setTempo(1.35);
                SoundFX.playPortal();
            } else if (obs.type === 'PORTAL_SPEED_NORM' && !obs.used) {
                obs.used = true;
                speedMult = 1.0;
                SoundFX.setTempo(1.0);
                SoundFX.playPortal();
            } else if (obs.type === 'BLOCK') {
                if (player.gravityDir === 1 && player.vy >= 0 && (player.y + 40 - player.vy) <= obs.y + 14) {
                    player.y = obs.y - 40;
                    player.vy = 0;
                    player.isGrounded = true;
                    player.rotation = Math.round(player.rotation / 90) * 90;
                } else if (player.gravityDir === -1 && player.vy <= 0 && (player.y - player.vy) >= obs.y + obs.h - 14) {
                    player.y = obs.y + obs.h;
                    player.vy = 0;
                    player.isGrounded = true;
                    player.rotation = Math.round(player.rotation / 90) * 90;
                } else {
                    triggerCrash();
                    return;
                }
            } else if (obs.type === 'SPIKE' || obs.type === 'SPIKE_DOWN') {
                const sBox = { x: obs.x + 11, y: obs.y + 10, w: obs.w - 22, h: obs.h - 12 };
                if (
                    pBox.x < sBox.x + sBox.w &&
                    pBox.x + pBox.w > sBox.x &&
                    pBox.y < sBox.y + sBox.h &&
                    pBox.y + pBox.h > sBox.y
                ) {
                    triggerCrash();
                    return;
                }
            }
        }
    }
}

function update() {
    if (SoundFX.beatPulse > 0) SoundFX.beatPulse = Math.max(0, SoundFX.beatPulse - 0.06);
    if (shakeTime > 0) shakeTime--;

    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.03;
        if (p.life <= 0) particles.splice(i, 1);
    }

    if (gameState !== 'PLAYING') return;

    frameCount++;
    const currentSpeed = (BASE_SPEED + (currentMode === 'ENDLESS' ? score * 0.004 : 0)) * speedMult;
    worldX += currentSpeed;

    score = Math.floor(worldX / 35);
    scoreEl.textContent = `SCORE: ${score}`;

    if (currentMode !== 'ENDLESS' && currentMode !== 'DAILY') {
        const pct = Math.min(100, Math.floor((worldX / levelEndX) * 100));
        progressBar.style.width = `${pct}%`;
        progressText.textContent = `${pct}%`;
        if (worldX >= levelEndX) {
            triggerWin();
            return;
        }
    }

    player.update();
    currentRunGhost.push({ y: player.y, rot: player.rotation });

    if (currentMode === 'ENDLESS' || currentMode === 'DAILY') {
        if (frameCount % Math.max(55, Math.floor(92 / speedMult)) === 0) {
            const randFn = currentMode === 'DAILY' ? seededRandom : Math.random;
            if (randFn() > 0.15) spawnEndlessChunk(randFn);
        }
        for (let i = obstacles.length - 1; i >= 0; i--) {
            obstacles[i].x -= currentSpeed;
            if (obstacles[i].x + obstacles[i].w < -100) obstacles.splice(i, 1);
        }
    } else {
        for (let obs of obstacles) {
            obs.x -= currentSpeed;
        }
    }

    checkCollisions();
}

function drawObstacle(obs) {
    if (obs.used && obs.type === 'COIN') return;

    if (obs.type === 'SPIKE') {
        ctx.fillStyle = '#ff007f';
        ctx.beginPath();
        ctx.moveTo(obs.x, obs.y + obs.h);
        ctx.lineTo(obs.x + obs.w / 2, obs.y);
        ctx.lineTo(obs.x + obs.w, obs.y + obs.h);
        ctx.closePath();
        ctx.fill();
    } else if (obs.type === 'SPIKE_DOWN') {
        ctx.fillStyle = '#ff007f';
        ctx.beginPath();
        ctx.moveTo(obs.x, obs.y);
        ctx.lineTo(obs.x + obs.w / 2, obs.y + obs.h);
        ctx.lineTo(obs.x + obs.w, obs.y);
        ctx.closePath();
        ctx.fill();
    } else if (obs.type === 'BLOCK') {
        ctx.fillStyle = '#7b00ff';
        ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(obs.x + 3, obs.y + 3, obs.w - 6, obs.h - 6);
    } else if (obs.type === 'PAD') {
        ctx.fillStyle = '#ffd700';
        ctx.fillRect(obs.x, obs.y + obs.h - 12, obs.w, 12);
    } else if (obs.type === 'ORB') {
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(obs.x + 20, obs.y + 20, 15, 0, Math.PI * 2);
        ctx.stroke();
    } else if (obs.type === 'COIN') {
        ctx.fillStyle = '#ffd700';
        ctx.beginPath();
        ctx.arc(obs.x + 20, obs.y + 20, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
    } else if (obs.type.startsWith('PORTAL_')) {
        const colors = {
            PORTAL_GRAV_FLIP: '#00f3ff',
            PORTAL_GRAV_NORM: '#ffd700',
            PORTAL_SHIP: '#ff007f',
            PORTAL_CUBE: '#39ff14',
            PORTAL_SPEED_FAST: '#ff6600',
            PORTAL_SPEED_NORM: '#00b8ff'
        };
        ctx.strokeStyle = colors[obs.type] || '#fff';
        ctx.lineWidth = 5;
        ctx.strokeRect(obs.x + 6, obs.y, 24, obs.h);
    }

    if (showHitboxes) {
        ctx.strokeStyle = '#ff2a2a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
    }
}

function draw() {
    ctx.save();
    if (shakeTime > 0) {
        ctx.translate((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const pulseAlpha = 0.06 + SoundFX.beatPulse * 0.08;
    ctx.strokeStyle = `rgba(0, 243, 255, ${pulseAlpha})`;
    ctx.lineWidth = 2 + SoundFX.beatPulse * 2;
    const offset = (worldX * 0.3) % 60;
    for (let x = -offset; x < canvas.width; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, CEIL_Y);
        ctx.lineTo(x, GROUND_Y);
        ctx.stroke();
    }

    ctx.fillStyle = '#090913';
    ctx.fillRect(0, 0, canvas.width, CEIL_Y);
    ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);

    ctx.strokeStyle = '#00f3ff';
    ctx.lineWidth = 3 + SoundFX.beatPulse * 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(canvas.width, GROUND_Y);
    ctx.moveTo(0, CEIL_Y);
    ctx.lineTo(canvas.width, CEIL_Y);
    ctx.stroke();

    if (gameState === 'EDITOR') {
        drawEditor();
        ctx.restore();
        return;
    }

    checkpoints.forEach(cp => {
        const screenX = player.x + (cp.worldX - worldX);
        ctx.fillStyle = '#39ff14';
        ctx.fillRect(screenX + 12, cp.y + 12, 16, 16);
    });

    obstacles.forEach(drawObstacle);

    const ghostData = AppState.ghostRuns[currentMode];
    if (gameState === 'PLAYING' && ghostData && ghostData[frameCount]) {
        const g = ghostData[frameCount];
        player.draw(player.x, g.y, g.rot, true);
    }

    if (gameState !== 'GAMEOVER') {
        player.draw(player.x, player.y, player.rotation, false);
        if (showHitboxes) {
            ctx.strokeStyle = '#39ff14';
            ctx.lineWidth = 2;
            ctx.strokeRect(player.x + 7, player.y + 7, 26, 26);
        }
    }

    particles.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillRect(p.x, p.y, p.size, p.size);
        ctx.globalAlpha = 1;
    });

    ctx.restore();
}
// game.js - Part 4 of 4: Level Editor, Input Controls & Boot Sequence

const EDITOR_TOOLS = ['SPIKE', 'BLOCK', 'PAD', 'ORB', 'COIN', 'PORTAL_GRAV_FLIP', 'PORTAL_SHIP', 'ERASE'];
let selectedTool = 'SPIKE';
let editorPage = 0;

function openEditor() {
    gameState = 'EDITOR';
    menuOverlay.classList.add('hidden');
    editorOverlay.classList.remove('hidden');
    renderEditorPalette();
}

function renderEditorPalette() {
    const pal = document.getElementById('editorPalette');
    pal.innerHTML = '';
    EDITOR_TOOLS.forEach(t => {
        const btn = document.createElement('button');
        btn.className = 'tool-btn' + (t === selectedTool ? ' active' : '');
        btn.textContent = t.replace('PORTAL_', '');
        btn.onclick = () => { selectedTool = t; renderEditorPalette(); };
        pal.appendChild(btn);
    });
    document.getElementById('editorPageLabel').textContent = `Sec ${editorPage + 1}`;
}

function drawEditor() {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < 20; gx++) {
        for (let gy = 1; gy <= 8; gy++) {
            ctx.strokeRect(gx * GRID, gy * GRID, GRID, GRID);
        }
    }
    const startGx = editorPage * 20;
    AppState.customLevel.objects.forEach(o => {
        if (o.gx >= startGx && o.gx < startGx + 20) {
            drawObstacle({ x: (o.gx - startGx) * GRID, y: o.gy * GRID, w: GRID, h: GRID, type: o.type });
        }
    });
}

canvas.addEventListener('click', async (e) => {
    if (gameState !== 'EDITOR') return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const gx = Math.floor(((e.clientX - rect.left) * scaleX) / GRID) + editorPage * 20;
    const gy = Math.floor(((e.clientY - rect.top) * scaleY) / GRID);

    if (gy < 1 || gy > 8) return;

    let objs = AppState.customLevel.objects.filter(o => !(o.gx === gx && o.gy === gy));
    if (selectedTool !== 'ERASE') {
        objs.push({ gx, gy, type: selectedTool });
    }
    await AppState.saveCustomLevel(objs);
});

function handlePress() {
    if (gameState !== 'PLAYING') return;
    if (!player.tryOrbJump()) {
        player.jump();
    }
}

window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP' || e.code === 'Escape') {
        if (gameState === 'PLAYING') { gameState = 'PAUSED'; pauseOverlay.classList.remove('hidden'); SoundFX.stopMusic(); }
        else if (gameState === 'PAUSED') { gameState = 'PLAYING'; pauseOverlay.classList.add('hidden'); SoundFX.startMusic(); }
    }
    if (e.code === 'KeyZ') dropCheckpoint();
    if (e.code === 'KeyX' && checkpoints.length > 0) checkpoints.pop();
    if (e.code === 'KeyH') { showHitboxes = !showHitboxes; }
    if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        if (!keys[e.code]) handlePress();
        keys[e.code] = true;
    }
});

window.addEventListener('keyup', (e) => { keys[e.code] = false; });

canvas.addEventListener('mousedown', () => { keys['MouseDown'] = true; handlePress(); });
window.addEventListener('mouseup', () => { keys['MouseDown'] = false; });
canvas.addEventListener('touchstart', (e) => { e.preventDefault(); keys['MouseDown'] = true; handlePress(); });
window.addEventListener('touchend', () => { keys['MouseDown'] = false; });

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.onclick = () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
        btn.classList.add('active');
        document.getElementById(btn.dataset.tab).classList.remove('hidden');
    };
});

document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.onclick = () => {
        document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        currentMode = btn.dataset.mode;
    };
});

document.getElementById('practiceToggle').onchange = (e) => { practiceMode = e.target.checked; };
document.getElementById('hitboxToggle').onchange = (e) => { showHitboxes = e.target.checked; };
document.getElementById('pauseHitboxToggle').onchange = (e) => { showHitboxes = e.target.checked; };

document.getElementById('playBtn').onclick = () => startGame(gameState === 'GAMEOVER');
document.getElementById('checkpointBtn').onclick = dropCheckpoint;

document.getElementById('pauseBtn').onclick = () => {
    if (gameState === 'PLAYING') { gameState = 'PAUSED'; pauseOverlay.classList.remove('hidden'); SoundFX.stopMusic(); }
};
document.getElementById('resumeBtn').onclick = () => {
    gameState = 'PLAYING'; pauseOverlay.classList.add('hidden'); SoundFX.startMusic();
};
document.getElementById('restartBtn').onclick = () => startGame(true);
document.getElementById('quitBtn').onclick = () => {
    gameState = 'START'; pauseOverlay.classList.add('hidden'); menuOverlay.classList.remove('hidden');
};

document.getElementById('muteBtn').onclick = (e) => {
    const muted = SoundFX.toggleMute();
    e.target.textContent = muted ? '🔇' : '🔊';
    if (!muted && gameState === 'PLAYING') SoundFX.startMusic();
};

document.getElementById('fullscreenBtn').onclick = () => {
    const el = document.getElementById('game-container');
    if (!document.fullscreenElement) {
        el.requestFullscreen().catch(() => {});
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    } else {
        document.exitFullscreen().catch(() => {});
    }
};

document.getElementById('shareBtn').onclick = async () => {
    const text = `🟦 SquareDazh Score: ${score} (Best: ${AppState.highScore}) | Mode: ${currentMode} | Coins: ${AppState.coins}`;
    if (navigator.share) {
        navigator.share({ title: 'SquareDazh', text }).catch(() => {});
    } else {
        await navigator.clipboard.writeText(text);
        document.getElementById('shareBtn').textContent = 'COPIED!';
        setTimeout(() => { document.getElementById('shareBtn').textContent = 'SHARE'; }, 1500);
    }
};

document.getElementById('openEditorBtn').onclick = openEditor;
document.getElementById('editorPrevBtn').onclick = () => { editorPage = Math.max(0, editorPage - 1); renderEditorPalette(); };
document.getElementById('editorNextBtn').onclick = () => { editorPage++; renderEditorPalette(); };
document.getElementById('editorClearBtn').onclick = async () => { await AppState.saveCustomLevel([]); };
document.getElementById('editorTestBtn').onclick = () => { currentMode = 'CUSTOM'; startGame(false); };
document.getElementById('editorExitBtn').onclick = () => {
    gameState = 'START'; editorOverlay.classList.add('hidden'); menuOverlay.classList.remove('hidden');
};
document.getElementById('editorExportBtn').onclick = async () => {
    const json = JSON.stringify(AppState.customLevel.objects);
    await navigator.clipboard.writeText(json);
    alert('Custom level JSON copied to clipboard!');
};
document.getElementById('importJsonBtn').onclick = async () => {
    const raw = prompt('Paste level JSON array:');
    if (!raw) return;
    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            await AppState.saveCustomLevel(parsed);
            alert('Custom level imported! Select CUSTOM LVL to play.');
        }
    } catch {
        alert('Invalid JSON format.');
    }
};

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

(async function boot() {
    await AppState.load();
    highScoreEl.textContent = `BEST: ${AppState.highScore}`;
    coinEl.textContent = `🪙 ${AppState.coins}`;
    gameLoop();
})();
