// Owns every system and runs the frame. Modes, menus and tests drive it through
// start(), pause(), resume(), finish() and toMenu().
import * as THREE from '../../lib/three.min.js';
import { U } from '../engine/shaders.js';
import { World } from '../engine/world.js';
import { FX } from '../engine/fx.js';
import { Events } from '../core/events.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Quality } from '../core/quality.js';
import { loadSave, writeSave, recordRun } from '../core/save.js';
import { CLOISTER } from '../config/maps/cloister.js';
import { QUALITY } from '../config/feel.js';
import { MODES } from '../modes/index.js';
import { CameraRig } from './camera.js';
import { Player } from './player.js';
import { loadDelver } from '../engine/delver.js';
import { Enemies } from './enemies.js';
import { Guns } from './gunplay.js';
import { Perks } from './perks.js';
import { Props } from './props.js';
import { Coins } from './coins.js';
import { Shop } from './shop.js';
import { Blade } from './blade.js';
import { HUD } from '../ui/hud.js';
import { Screens } from '../ui/screens.js';
import { damp } from '../core/math.js';

export class Game {
  constructor() {
    this.save = loadSave(); this.settings = this.save.settings; this.events = new Events(); this.audio = new Audio(this.settings);
    this.state = 'boot'; this.time = 0; this.scale = 1; this.stop = 0; this.last = 0; this.overT = 0;
  }

  async boot(progress) {
    const q = QUALITY[this.settings.quality] || QUALITY.medium; const canvas = document.getElementById('view');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, alpha: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.18; this.renderer.info.autoReset = true;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x04070a); this.camera = new THREE.PerspectiveCamera(80, 0.5, 0.08, 120);
    const pause = () => new Promise(r => setTimeout(r));
    const bodyData = loadDelver(); bodyData.catch(() => {}); progress(0.05); await pause(); await this.audio.prepare(k => progress(0.05 + k * 0.4)); progress(0.5); await pause();
    this.world = new World(CLOISTER, this.scene); progress(0.75); await pause();
    this.fx = new FX(this.scene, this.world, this.audio); this.input = new Input(document.getElementById('pad'), this.settings); this.cam = new CameraRig(this);
    this.player = new Player(this, await bodyData); this.guns = new Guns(this); this.perks = new Perks(this); this.enemies = new Enemies(this); this.props = new Props(this); this.coins = new Coins(this); this.blade = new Blade(this); this.shop = new Shop(this); progress(0.9); await pause();
    this.modes = {}; for (const k in MODES) this.modes[k] = new MODES[k](this); this.mode = this.modes.horde; this.quality = new Quality(this); this.cam.resize(1, 2); this.hud = new HUD(this); this.screens = new Screens(this);

    this.applySettings(); new ResizeObserver(() => this.resize()).observe(document.getElementById('app')); window.addEventListener('orientationchange', () => { for (const t of [250, 700]) setTimeout(() => { this.resize(); this.hud.layout(); }, t); }); this.resize();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); this.audio.suspend(); this.persist(); } else { this.last = 0; if (this.audio.ctx) this.audio.unlock(); } }); window.addEventListener('pagehide', () => this.persist());
    // iOS only lets sound start, or restart after a call, from a finished tap.
    for (const n of ['touchend', 'click', 'keydown']) window.addEventListener(n, () => { if (this.audio.ctx ? this.audio.ctx.state !== 'running' : false) this.audio.unlock(); }, { passive: true });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.pause(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; });
    this.input.onPress = id => { if (id === 'pause') this.state === 'play' ? this.pause() : this.state === 'paused' && this.screens.name === 'pause' ? this.resume() : this.closeShop(); else if (id === 'mute') this.toggleMute(); else if (id === 'interact') { this.input.pressed('interact'); if (this.state === 'play') this.props.use(); } };

    // Draw once with everything visible so shaders compile before play begins.
    this.prewarm(); progress(1); this.toMenu(); requestAnimationFrame(t => this.frame(t));
  }

  prewarm() {
    const p = this.player; p.reset(this.world.start); this.cam.reset(0); this.cam.update(0.016); const e1 = this.enemies.spawn('shambler', { x: 13, z: 14, kind: 'grave' }, { hp: 50, round: 1 }), e2 = this.enemies.spawn('runner', { x: 15, z: 14, kind: 'grave' }, { hp: 50, round: 1 }); for (const e of [e1, e2]) { e.y = 0; e.rise = 1; } this.guns.sight(); p.animate(0.016); p.trailMesh.visible = true;
    this.coins.drop(14, 0.5, 14, 2); this.blade.throw(14, 1, 14, 0, -1, this.shop.blade(6)); this.coins.update(0.016); this.fx.explosion(14, 1, 14, 2); this.fx.casing(14, 1, 14, 0, 1, 0, 'brass'); this.fx.debris.add(14, 1, 14, 0, 0, 0, 0.1, 0.1, 0.1, 1, 1, 1, 1); this.fx.numbers.show(14, 1, 14, 10, 0, null); this.draw(0.016); this.renderer.compile(this.scene, this.camera); this.renderer.render(this.scene, this.camera); p.trailMesh.visible = false; this.enemies.reset(); this.coins.reset(); this.blade.reset(); this.fx.clear();
  }

  applySettings() {
    const S = this.settings; this.audio.applyVolume?.(); if (this.audio.ctx && navigator.audioSession) try { navigator.audioSession.type = S.playInSilentMode ? 'playback' : 'ambient'; } catch { /* unsupported */ }
    this.fx.quality(S.quality); this.fx.numbers.on = S.damageNumbers; this.world.sky.visible = QUALITY[S.quality].sky; this.quality.reset(); document.getElementById('fps').hidden = !S.showFps; this.resize(); this.hud.layout();
  }
  persist() { writeSave(this.save); }
  toggleMute() { this.settings.muted = !this.settings.muted; this.audio.applyVolume(); this.persist(); }

  resize() {
    const a = document.getElementById('app'), w = a.clientWidth, h = a.clientHeight; if (!w || !h) return; this.renderer.setPixelRatio(this.quality.dpr); this.renderer.setSize(w, h, false); this.cam.resize(w, h); this.fx.numbers.view.value.set(w, h); if (this.w !== w || this.h !== h) { const turned = this.w && (this.w > this.h) !== (w > h); this.w = w; this.h = h; if (turned) this.rotated(); this.hud.layout(); }
  }

  // Turning the phone moves every control, so hold the fight until the player is ready.
  rotated() { this.input.clear(); this.pause(); this.screens.rotated(); }

  // --- flow ---------------------------------------------------------------------
  start(id) {
    this.audio.unlock(); this.mode.stop(); this.mode = this.modes[id]; this.events.emit('runStart'); this.enemies.reset(); this.fx.clear(); this.player.reset(this.world.start); this.perks.reset(); this.guns.reset(); this.shop.reset(); this.props.reset(); this.coins.reset(); this.blade.reset(); this.cam.reset(this.world.start.yaw); this.hud.reset(); this.scale = 1; this.stop = 0; this.overT = 0; this.time = 0; U.uFlicker.value = 1;
    this.screens.close(); document.getElementById('hud').hidden = false; this.state = 'play'; this.input.setEnabled(true); this.mode.start(); this.quality.warm = 0; this.hud.layout(); this.last = 0;
  }
  pause() { if (this.state !== 'play' || !this.player.alive) return; this.state = 'paused'; this.input.setEnabled(false); this.audio.setMuffle(0.6); this.screens.pause(); }
  resume() { if (this.state !== 'paused') return; this.screens.close(); this.state = 'play'; this.input.setEnabled(true); this.hud.layout(); this.last = 0; }
  // Between rounds. The fight waits until the player leaves the shop.
  openShop() { if (this.state !== 'play' || !this.player.alive) return; this.state = 'shop'; this.mode.shopT = 0; this.coins.sweep(); this.input.setEnabled(false); this.audio.setMuffle(0.4); this.screens.shop(); }
  closeShop() { if (this.state !== 'shop') return; this.state = 'paused'; this.resume(); }
  finish() { // Death, or the player ending the run from the pause menu.
    if (this.state === 'over' || this.state === 'menu') return; this.state = 'over'; this.input.setEnabled(false); const e = this.mode.result(); this.mode.stop(); for (const k of e.perks) if (!this.save.discovered.perks.includes(k)) this.save.discovered.perks.push(k); const res = recordRun(this.save, this.mode.id, e); this.audio.setMuffle(0.35); document.getElementById('hud').hidden = true; document.getElementById('hurt').style.opacity = 0; this.screens.over(e, res);
  }
  toMenu() { this.state = 'menu'; this.input.setEnabled(false); this.mode.stop(); this.enemies.reset(); this.enemies.draw(); this.coins.reset(); this.blade.reset(); this.fx.clear(); this.guns.model.group.visible = false; this.player.group.visible = false; U.uLCol.value[2].set(0, 0, 0); document.getElementById('hud').hidden = true; document.getElementById('hurt').style.opacity = 0; this.audio.setMuffle(0); this.screens.main(); }
  hitstop(s) { this.stop = Math.max(this.stop, s); }

  // --- frame ---------------------------------------------------------------------
  frame(now) {
    requestAnimationFrame(t => this.frame(t)); if (this.manual || this.lost) return; const raw = this.last ? (now - this.last) / 1000 : 1 / 60; this.last = now; const dt = Math.min(raw, 0.05); if (document.hidden) return;
    if (this.state === 'play') { this.quality.frame(raw); this.tick(dt); } else if (this.state === 'menu') { this.time += dt; U.uTime.value += dt; this.cam.attract(dt); this.fx.flat.begin(); this.fx.flat.end(); this.fx.update(dt, this.camera.position); this.renderer.render(this.scene, this.camera); } else if (this.state === 'over') { U.uTime.value += dt; this.scale = 0.4; this.step(dt * 0.4); this.draw(dt * 0.4); this.renderer.render(this.scene, this.camera); }
    if (this.settings.showFps && (this.fpsT = (this.fpsT || 0) + raw) > 0.5) { this.fpsT = 0; document.getElementById('fps').textContent = `${this.quality.fps} fps, ${this.quality.dpr.toFixed(2)}x, ${this.renderer.info.render.calls} calls`; }
  }

  // One frame of play. Aim uses real time so it never feels slowed or delayed.
  tick(dt) {
    this.input.poll(); this.guns.look(dt); const slow = this.player.alive ? 1 : 0.32; this.scale = damp(this.scale, slow, this.player.alive ? 12 : 7, dt); let k = this.scale; if (this.stop > 0) { this.stop -= dt; k *= 0.06; }
    const sim = dt * k, n = sim > 0.026 ? 2 : 1; for (let i = 0; i < n; i++) this.step(sim / n, dt / n); U.uTime.value += sim; this.draw(sim); this.hud.update(dt); this.renderer.render(this.scene, this.camera);
    if (!this.player.alive && (this.overT += dt) > 1.7) this.finish();
  }

  // Simulation only; tests call this directly to run faster than real time.
  step(dt, real = dt) {
    this.time += dt; this.player.move(dt); this.cam.update(real); this.guns.sight(); this.player.animate(dt); if (this.state === 'play') this.guns.update(dt); this.perks.update(); if (this.state === 'play') this.props.update(dt); this.enemies.update(dt); this.blade.update(dt); this.coins.update(dt); if (this.state === 'play') this.mode.update(dt); this.input.queue.delete('jump');
  }

  draw(dt) {
    const p = this.player, F = this.fx; F.flat.begin(); this.enemies.draw(); if (p.alive) { const g = this.world.ground(p.x, p.z, 0.3, p.y, 0.4), h = p.y - g; F.shadow(p.x, g, p.z, 0.66 - Math.min(0.24, h * 0.14), 0.72); if (!p.grounded) F.flat.flat(5, p.x, g + 0.02, p.z, 0.4, 0.4, 0.5, 0.42, 0.28, 0); } F.drawRings(dt); F.flat.end(); F.update(dt, this.camera.position);
  }
}
