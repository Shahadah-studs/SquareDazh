// app.js - Part 1 of 4: Skins, Faces, Trails & Hand-Crafted Levels

const SKINS = [
    { id: 'cyber', name: 'Cyber Cyan', color: '#00f3ff', eye: '#090913', reqType: 'score', req: 0 },
    { id: 'pink', name: 'Neon Pink', color: '#ff007f', eye: '#ffffff', reqType: 'score', req: 25 },
    { id: 'lime', name: 'Toxic Lime', color: '#39ff14', eye: '#090913', reqType: 'score', req: 60 },
    { id: 'gold', name: 'Solar Gold', color: '#ffd700', eye: '#1a103c', reqType: 'coins', req: 2 },
    { id: 'void', name: 'Phantom Void', color: '#b829ff', eye: '#00f3ff', reqType: 'coins', req: 4 },
    { id: 'crimson', name: 'Overdrive Red', color: '#ff2a2a', eye: '#ffd700', reqType: 'coins', req: 6 }
];

const FACES = [
    { id: 'classic', label: '😐' },
    { id: 'angry', label: '😠' },
    { id: 'happy', label: '😄' },
    { id: 'cyclops', label: '👁️' }
];

const TRAILS = [
    { id: 'neon', label: 'Neon' },
    { id: 'fire', label: 'Fire' },
    { id: 'pixel', label: 'Pixel' },
    { id: 'rainbow', label: 'RGB' }
];

// Built-in Hand-Crafted Levels (Grid unit = 40px, Ground row = 8, Ceiling row = 1)
const LEVELS = {
    LVL1: {
        name: 'Level 1: Neon Genesis',
        length: 65,
        objects: [
            { gx: 10, gy: 8, type: 'SPIKE' },
            { gx: 17, gy: 8, type: 'BLOCK' }, { gx: 18, gy: 8, type: 'BLOCK' }, { gx: 18, gy: 7, type: 'COIN' },
            { gx: 24, gy: 8, type: 'PAD' }, { gx: 26, gy: 8, type: 'SPIKE' }, { gx: 27, gy: 8, type: 'SPIKE' }, { gx: 28, gy: 8, type: 'SPIKE' },
            { gx: 34, gy: 7, type: 'ORB' }, { gx: 34, gy: 8, type: 'SPIKE' }, { gx: 35, gy: 8, type: 'SPIKE' },
            { gx: 40, gy: 8, type: 'PORTAL_SPEED_FAST' },
            { gx: 45, gy: 8, type: 'SPIKE' }, { gx: 46, gy: 5, type: 'COIN' },
            { gx: 51, gy: 8, type: 'BLOCK' }, { gx: 52, gy: 8, type: 'BLOCK' }, { gx: 52, gy: 7, type: 'SPIKE' },
            { gx: 58, gy: 6, type: 'ORB' }, { gx: 58, gy: 8, type: 'SPIKE' }, { gx: 59, gy: 8, type: 'SPIKE' }, { gx: 60, gy: 4, type: 'COIN' }
        ]
    },
    LVL2: {
        name: 'Level 2: Gravity Flux',
        length: 75,
        objects: [
            { gx: 10, gy: 8, type: 'PORTAL_GRAV_FLIP' },
            { gx: 16, gy: 1, type: 'SPIKE_DOWN' },
            { gx: 22, gy: 1, type: 'BLOCK' }, { gx: 23, gy: 2, type: 'COIN' },
            { gx: 28, gy: 1, type: 'PORTAL_GRAV_NORM' },
            { gx: 34, gy: 8, type: 'PORTAL_SHIP' },
            { gx: 40, gy: 8, type: 'SPIKE' }, { gx: 40, gy: 1, type: 'SPIKE_DOWN' },
            { gx: 45, gy: 4, type: 'COIN' },
            { gx: 48, gy: 7, type: 'BLOCK' }, { gx: 48, gy: 8, type: 'BLOCK' }, { gx: 48, gy: 1, type: 'SPIKE_DOWN' },
            { gx: 55, gy: 8, type: 'PORTAL_CUBE' },
            { gx: 60, gy: 8, type: 'PAD' }, { gx: 62, gy: 8, type: 'SPIKE' }, { gx: 63, gy: 8, type: 'SPIKE' },
            { gx: 68, gy: 6, type: 'ORB' }, { gx: 68, gy: 8, type: 'SPIKE' }, { gx: 70, gy: 4, type: 'COIN' }
        ]
    }
};
// app.js - Part 2 of 4: IndexedDB Save Manager

const SaveDB = {
    dbName: 'SquareDazhUltimateDB',
    storeName: 'saveData',
    db: null,

    async init() {
        return new Promise((resolve) => {
            const req = indexedDB.open(this.dbName, 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    db.createObjectStore(this.storeName);
                }
            };
            req.onsuccess = (e) => { this.db = e.target.result; resolve(); };
            req.onerror = () => resolve();
        });
    },

    async get(key, def) {
        if (!this.db) return def;
        return new Promise((resolve) => {
            const tx = this.db.transaction(this.storeName, 'readonly');
            const req = tx.objectStore(this.storeName).get(key);
            req.onsuccess = () => resolve(req.result !== undefined ? req.result : def);
            req.onerror = () => resolve(def);
        });
    },

    async set(key, val) {
        if (!this.db) return;
        return new Promise((resolve) => {
            const tx = this.db.transaction(this.storeName, 'readwrite');
            tx.objectStore(this.storeName).put(val, key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    }
};
// app.js - Part 3 of 4: Web Audio API Synthesizer & Beat Pulse

const SoundFX = {
    ctx: null,
    muted: false,
    bgmTimer: null,
    step: 0,
    tempoScale: 1,
    beatPulse: 0,

    init() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioCtx();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
    },

    toggleMute() {
        this.muted = !this.muted;
        if (this.muted) this.stopMusic();
        return this.muted;
    },

    tone(type, f1, f2, dur, vol) {
        if (this.muted) return;
        this.init();
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f1, now);
        if (f2) osc.frequency.exponentialRampToValueAtTime(f2, now + dur);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur);
    },

    playJump() { this.tone('square', 190, 520, 0.13, 0.11); },
    playPad() { this.tone('triangle', 320, 980, 0.24, 0.16); },
    playOrb() { this.tone('sine', 440, 880, 0.18, 0.15); },
    playPortal() { this.tone('sawtooth', 240, 720, 0.28, 0.12); },
    playCoin() { this.tone('sine', 784, 1046, 0.22, 0.16); },
    playCrash() { this.tone('sawtooth', 160, 32, 0.35, 0.22); },

    setTempo(scale) {
        if (this.tempoScale === scale) return;
        this.tempoScale = scale;
        if (this.bgmTimer) {
            this.stopMusic();
            this.startMusic();
        }
    },

    startMusic() {
        if (this.muted || this.bgmTimer) return;
        this.init();
        const notes = [110, 110, 146.83, 130.81, 110, 164.81, 146.83, 130.81];
        const interval = Math.max(110, Math.floor(190 / this.tempoScale));
        this.bgmTimer = setInterval(() => {
            if (this.muted) return;
            this.beatPulse = 1.0;
            const freq = notes[this.step % notes.length];
            this.tone('sawtooth', freq, null, 0.15, 0.05);
            this.step++;
        }, interval);
    },

    stopMusic() {
        if (this.bgmTimer) {
            clearInterval(this.bgmTimer);
            this.bgmTimer = null;
        }
    }
};
// app.js - Part 4 of 4: Global App State & Garage Renderer

const AppState = {
    highScore: 0,
    coins: 0,
    selectedSkin: 'cyber',
    selectedFace: 'classic',
    selectedTrail: 'neon',
    customLevel: { name: 'Custom Level', length: 65, objects: [] },
    ghostRuns: {},

    async load() {
        await SaveDB.init();
        this.highScore = await SaveDB.get('highScore', 0);
        this.coins = await SaveDB.get('coins', 0);
        this.selectedSkin = await SaveDB.get('selectedSkin', 'cyber');
        this.selectedFace = await SaveDB.get('selectedFace', 'classic');
        this.selectedTrail = await SaveDB.get('selectedTrail', 'neon');
        this.customLevel = await SaveDB.get('customLevel', {
            name: 'Custom Level',
            length: 65,
            objects: [{ gx: 10, gy: 8, type: 'SPIKE' }, { gx: 16, gy: 8, type: 'PAD' }]
        });
        this.ghostRuns = await SaveDB.get('ghostRuns', {});
        this.renderGarage();
    },

    getSkin() {
        return SKINS.find(s => s.id === this.selectedSkin) || SKINS[0];
    },

    async addCoin() {
        this.coins++;
        await SaveDB.set('coins', this.coins);
        this.renderGarage();
    },

    async updateHighScore(score) {
        if (score > this.highScore) {
            this.highScore = score;
            await SaveDB.set('highScore', this.highScore);
            this.renderGarage();
            return true;
        }
        return false;
    },

    async saveGhost(mode, frames) {
        if (!this.ghostRuns[mode] || frames.length > this.ghostRuns[mode].length) {
            this.ghostRuns[mode] = frames;
            await SaveDB.set('ghostRuns', this.ghostRuns);
        }
    },

    async saveCustomLevel(objects) {
        this.customLevel.objects = objects;
        await SaveDB.set('customLevel', this.customLevel);
    },

    renderGarage() {
        const skinGrid = document.getElementById('skinGrid');
        const faceGrid = document.getElementById('faceGrid');
        const trailGrid = document.getElementById('trailGrid');
        const statusEl = document.getElementById('skinStatus');
        if (!skinGrid) return;

        skinGrid.innerHTML = '';
        SKINS.forEach(skin => {
            const unlocked = skin.reqType === 'score'
                ? this.highScore >= skin.req
                : this.coins >= skin.req;

            const div = document.createElement('div');
            div.className = 'skin-item' +
                (skin.id === this.selectedSkin ? ' selected' : '') +
                (!unlocked ? ' locked' : '');

            const swatch = document.createElement('div');
            swatch.className = 'skin-swatch';
            swatch.style.backgroundColor = skin.color;
            div.appendChild(swatch);

            if (!unlocked) {
                const lbl = document.createElement('span');
                lbl.className = 'lock-label';
                lbl.textContent = skin.reqType === 'score' ? `${skin.req}pt` : `🪙${skin.req}`;
                div.appendChild(lbl);
            }

            div.onclick = async () => {
                if (!unlocked) {
                    statusEl.textContent = skin.reqType === 'score'
                        ? `Need ${skin.req} Score`
                        : `Need ${skin.req} Coins`;
                    return;
                }
                this.selectedSkin = skin.id;
                statusEl.textContent = skin.name;
                await SaveDB.set('selectedSkin', skin.id);
                this.renderGarage();
            };
            skinGrid.appendChild(div);
        });

        faceGrid.innerHTML = '';
        FACES.forEach(f => {
            const div = document.createElement('div');
            div.className = 'mini-item' + (f.id === this.selectedFace ? ' selected' : '');
            div.textContent = f.label;
            div.onclick = async () => {
                this.selectedFace = f.id;
                await SaveDB.set('selectedFace', f.id);
                this.renderGarage();
            };
            faceGrid.appendChild(div);
        });

        trailGrid.innerHTML = '';
        TRAILS.forEach(t => {
            const div = document.createElement('div');
            div.className = 'mini-item' + (t.id === this.selectedTrail ? ' selected' : '');
            div.textContent = t.label;
            div.onclick = async () => {
                this.selectedTrail = t.id;
                await SaveDB.set('selectedTrail', t.id);
                this.renderGarage();
            };
            trailGrid.appendChild(div);
        });
    }
};
