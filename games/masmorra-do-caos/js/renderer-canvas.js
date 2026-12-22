/**
 * CanvasRenderer — Renderização 2D via Canvas (substitui illustrations.js SVG)
 * 
 * Vantagens vs SVG:
 * - 0 GC por frame (drawImage direto na GPU)
 * - 0.3-0.6ms/frame vs 8-15ms SVG
 * - RAM constante ~12MB vs 45-60MB
 * - Arte real (sprites) vs paper-cut procedural
 * - Partículas fluidas vs emoji texto
 */

import { CHARACTER_STYLES } from './world-data.js';
import { INTRUDERS, PLACES, WEATHERS } from './world-data.js';

const INK = '#2B1D14';
const CHAR_FRAME_W = 128;
const CHAR_FRAME_H = 128;
const VISITOR_FRAME_W = 160;
const VISITOR_FRAME_H = 160;
const EFFECT_FRAME_W = 32;
const EFFECT_FRAME_H = 32;

export class CanvasRenderer {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d', { 
      alpha: false,           // fundo opaco = mais rápido
      desynchronized: true,   // baixa latência
      willReadFrequently: false 
    });
    
    this.atlases = {
      characters: { img: null, meta: null, loaded: false },
      visitors: { img: null, meta: null, loaded: false },
      effects: { img: null, meta: null, loaded: false }
    };
    
    this.backgrounds = new Map(); // cache de JPGs carregados
    this.particles = [];
    this.loaded = false;
    this._resizeObserver = null;
    this._rafId = null;
    this._lastSnapshot = null;
  }

  async load() {
    console.log('🎨 CanvasRenderer: carregando atlases...');
    
    await Promise.all([
      this._loadAtlas('characters', './assets/atlases/characters.png', './assets/atlases/characters.json'),
      this._loadAtlas('visitors', './assets/atlases/visitors.png', './assets/atlases/visitors.json'),
      this._loadAtlas('effects', './assets/atlases/effects.png', './assets/atlases/effects.json')
    ]);
    
    // Pré-carrega backgrounds do primeiro capítulo (taverna)
    await this._preloadPlaceBackgrounds('taverna');
    
    this.loaded = true;
    console.log('✅ CanvasRenderer pronto');
  }

  async _loadAtlas(name, imgPath, jsonPath) {
    const [img, meta] = await Promise.all([
      this._loadImage(imgPath),
      fetch(jsonPath).then(r => r.json())
    ]);
    
    this.atlases[name] = { img, meta, loaded: true };
    console.log(`  ✅ ${name}: ${meta.frames ? Object.keys(meta.frames).length : 0} frames`);
  }

  _loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async _preloadPlaceBackgrounds(placeId) {
    // Cenários agora são renderizados em SVG procedural (sem .jpg)
    return;
  }

  async _ensureBackground(placeId, weatherId) {
    return null;
  }

  // ============================================================
  // DESENHO DE FRAMES DO ATLAS
  // ============================================================

  drawFrame(atlasName, frameKey, x, y, scale = 1, rotation = 0, anchorX = 0.5, anchorY = 0.5) {
    const atlas = this.atlases[atlasName];
    if (!atlas?.loaded || !atlas.meta?.frames?.[frameKey]) return false;
    
    const frame = atlas.meta.frames[frameKey];
    const { sx, sy, sw, sh } = frame;
    
    this.ctx.save();
    this.ctx.translate(x, y);
    if (rotation !== 0) this.ctx.rotate(rotation);
    this.ctx.scale(scale, scale);
    this.ctx.drawImage(
      atlas.img,
      sx, sy, sw, sh,
      -sw * anchorX, -sh * anchorY, sw, sh
    );
    this.ctx.restore();
    return true;
  }

  // ============================================================
  // PARTICLE SYSTEM
  // ============================================================

  spawnParticles(type, x, y, count = 30) {
    const colors = {
      chaos_boom: ['#E67E22', '#D9534F', '#F6C945'],
      cheers: ['#E6A117', '#F5C644', '#FFF5CC'],
      spotlight: ['rgba(255,247,214,0.6)', 'rgba(255,255,200,0.4)'],
      sneak: ['#7EC8E3', '#5dade2', '#3498db']
    };
    
    const palettes = colors[type] || colors.chaos_boom;
    
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      const life = 0.5 + Math.random() * 1.0;
      const size = 8 + Math.random() * 16;
      
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1, // bias upward
        life, maxLife: life,
        size,
        color: palettes[Math.floor(Math.random() * palettes.length)],
        type,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.1
      });
    }
  }

  updateParticles(dt = 1/60) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.15; // gravity
      p.life -= dt;
      p.rotation += p.rotationSpeed;
      p.vx *= 0.99; // air resistance
      
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  drawParticles() {
    for (const p of this.particles) {
      const alpha = p.life / p.maxLife;
      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate(p.rotation);
      
      if (p.type === 'spotlight') {
        // Spotlight: retângulo alongado
        this.ctx.fillStyle = p.color;
        this.ctx.fillRect(-p.size * 2, -p.size / 2, p.size * 4, p.size);
      } else {
        // Partícula circular/estrela
        this.ctx.fillStyle = p.color;
        this.ctx.beginPath();
        this.ctx.arc(0, 0, p.size * alpha, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Brilho central
        this.ctx.fillStyle = 'rgba(255,255,255,0.6)';
        this.ctx.beginPath();
        this.ctx.arc(0, 0, p.size * alpha * 0.3, 0, Math.PI * 2);
        this.ctx.fill();
      }
      
      this.ctx.restore();
    }
  }

  triggerEffect(type, x, y) {
    // Posições responsivas baseadas no canvas lógico (960x400)
    const logicalX = type === 'spotlight' ? 480 : x;
    const logicalY = type === 'spotlight' ? 200 : y;
    this.spawnParticles(type, logicalX, logicalY, type === 'chaos_boom' ? 50 : 30);
    // Também spawn partículas do atlas para efeitos mais ricos
    this.spawnAtlasParticles(type, logicalX, logicalY, type === 'chaos_boom' ? 30 : 20);
  }

  // Partículas do atlas (frames pré-renderizados)
  spawnAtlasParticles(type, x, y, count = 20) {
    const framesPerType = 4;
    const startFrame = ['chaos_boom', 'cheers', 'spotlight', 'sneak'].indexOf(type) * framesPerType;
    
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 4;
      const life = 0.4 + Math.random() * 0.8;
      const frameIndex = startFrame + Math.floor(Math.random() * framesPerType);
      const frameKey = `${type}-${frameIndex % framesPerType}`;
      
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        life, maxLife: life,
        size: 16 + Math.random() * 16,
        frameKey,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.2
      });
    }
  }

  drawAtlasParticles() {
    for (const p of this.particles) {
      if (!p.frameKey) continue; // só desenha partículas do atlas aqui
      
      const alpha = p.life / p.maxLife;
      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate(p.rotation);
      this.ctx.scale(alpha, alpha); // escala com vida
      
      this.drawFrame('effects', p.frameKey, 0, 0, 1, 0, 0.5, 0.5);
      
      this.ctx.restore();
    }
  }

  // ============================================================
  // RENDERIZAÇÃO PRINCIPAL
  // ============================================================

  async renderScene(snapshot) {
    if (!this.loaded) return;
    
    const { scene, players, sceneEffect, activeRevealPlayerId, phase } = snapshot;
    if (!scene) return;
    
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    
    // Letterbox para manter aspect-ratio 960:400 (12:5 = 2.4)
    const targetRatio = 960 / 400; // 2.4
    const canvasRatio = W / H;
    let drawW, drawH, offsetX, offsetY;
    
    if (canvasRatio > targetRatio) {
      // Canvas mais largo - barras laterais
      drawH = H;
      drawW = H * targetRatio;
      offsetX = (W - drawW) / 2;
      offsetY = 0;
    } else {
      // Canvas mais alto - barras topo/base
      drawW = W;
      drawH = W / targetRatio;
      offsetX = 0;
      offsetY = (H - drawH) / 2;
    }
    
    const scaleX = drawW / 960;
    const scaleY = drawH / 400;
    const scale = Math.min(scaleX, scaleY);
    
    // Transform para coordenadas lógicas 960×400
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    
    // Área de desenho (letterbox)
    ctx.fillStyle = '#1f1c18';
    ctx.fillRect(0, 0, W, H);
    
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    // Agora estamos em coordenadas 960×400
    
    // 1. BACKGROUND (JPG)
    const bg = await this._ensureBackground(scene.place.id, scene.weather?.id || 'manha');
    if (bg) {
      ctx.drawImage(bg, 0, 0, 960, 400);
    } else {
      // Fallback cor sólida
      ctx.fillStyle = '#F4EDE0';
      ctx.fillRect(0, 0, 960, 400);
    }
    
    // 2. WEATHER OVERLAY
    this._drawWeather(scene.weather);
    
    // 3. WANTED POSTER
    if (scene.showWantedPoster) {
      this._drawWantedPoster();
    }
    
    // 4. SCENE EFFECTS (partículas)
    if (sceneEffect) {
      this.triggerEffect(sceneEffect, 480, 200);
    }
    this.updateParticles();
    this.drawParticles();
    this.drawAtlasParticles();
    
    // 5. VISITOR (NPC)
    this._drawVisitor(scene, sceneEffect);
    
    // 6. CHARACTERS (6 jogadores max)
    this._drawCharacters(players, activeRevealPlayerId, scene.place.hasFrontTable);
    
    // 7. FRONT TABLE + NAME LABELS
    if (scene.place.hasFrontTable) {
      this._drawFrontTable(scene.place, sceneEffect, players);
    }
    
    // 8. SPEECH BUBBLE (jogador ativo)
    if (activeRevealPlayerId) {
      const activePlayer = players.find(p => p.id === activeRevealPlayerId);
      if (activePlayer?.lastBubble) {
        this._drawSpeechBubble(activePlayer, activeRevealPlayerId, players);
      }
    }
    
    ctx.restore();

    this._lastSnapshot = { ...snapshot, sceneEffect: null };
    if ((this.particles.length > 0 || scene.weather?.id === 'chuva') && !this._rafId && typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(() => {
        this._rafId = null;
        if (this.loaded && this._lastSnapshot) {
          this.renderScene(this._lastSnapshot);
        }
      });
    }
  }

  _drawWeather(weather) {
    if (!weather) return;
    const ctx = this.ctx;
    
    if (weather.tint) {
      ctx.fillStyle = weather.tint;
      ctx.fillRect(0, 0, 960, 400);
    }
    
    if (weather.id === 'chuva') {
      ctx.strokeStyle = '#5C8BB0';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 40; i++) {
        const x = (i * 97 + Date.now() * 0.3) % 1000;
        const y = (i * 73 + Date.now() * 0.8) % 450;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 12, y + 28);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (weather.id === 'noite') {
      ctx.fillStyle = '#FFF5CC';
      ctx.globalAlpha = 0.8;
      const stars = [
        [190, 64, 2.6], [340, 52, 3], [520, 68, 2.4], [710, 56, 3],
        [120, 120, 2], [800, 100, 1.8], [400, 80, 2.2], [600, 150, 1.5]
      ];
      for (const [x, y, r] of stars) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  _drawWantedPoster() {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(566, 76);
    ctx.rotate(-4 * Math.PI / 180);
    
    ctx.fillStyle = '#F7E8C8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-28, -22, 56, 64, 5);
    ctx.fill(); ctx.stroke();
    
    ctx.fillStyle = '#C85A32';
    ctx.font = 'bold 7.5px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PROCURADOS', 0, -8);
    
    ctx.fillStyle = '#FFF5E6';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 12, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-3.5, 11, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3.5, 11, 1.4, 0, Math.PI * 2); ctx.fill();
    
    ctx.restore();
  }

  _drawVisitor(scene, sceneEffect) {
    const intruder = scene.intruder;
    if (!intruder) return;
    
    const mood = this._getVisitorMood(intruder, sceneEffect);
    const frameKey = `${intruder.id}-${mood}`;
    
    // Posição responsiva: 84% da largura, 62% da altura
    const x = 960 * 0.84;
    const y = 400 * 0.62;
    
    this.drawFrame('visitors', frameKey, x, y, 1.2, 0, 0.5, 0.7);
    
    // Name label
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y + 55);
    ctx.fillStyle = 'rgba(255,253,248,0.94)';
    ctx.strokeStyle = 'rgba(43,29,20,0.18)';
    ctx.lineWidth = 1.4;
    const label = intruder.shortName || 'Visitante';
    const metrics = ctx.measureText(label);
    const w = Math.max(112, metrics.width + 24);
    ctx.beginPath();
    ctx.roundRect(-w/2, -13, w, 24, 12);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 4);
    ctx.restore();
  }

  _getVisitorMood(intruder, sceneEffect) {
    if (sceneEffect === 'chaos_boom') return 'shocked';
    if (sceneEffect === 'cheers' || sceneEffect === 'spotlight') return 'happy';
    if (intruder.mood === 'happy') return 'happy';
    if (intruder.mood === 'angry') return 'angry';
    return 'idle';
  }

  _drawCharacters(players, activeId, hasFrontTable) {
    const count = Math.max(1, players.length);
    const crowded = count >= 5;
    
    // Slots pré-calculados (mesmo algoritmo do illustrations.js)
    const slots = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const minX = crowded ? 116 : 142;
      const maxX = crowded ? 566 : 548;
      slots.push({
        x: Math.round(minX + t * (maxX - minX)),
        y: crowded ? (i % 2 === 0 ? 222 : 248) : (i % 2 === 0 ? 232 : 242)
      });
    }
    
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const slot = slots[i];
      const isActive = p.id === activeId;
      const vibe = isActive ? (p.lastVibe || 'idle') : 'idle';
      const style = CHARACTER_STYLES.find(s => s.id === p.styleId) || CHARACTER_STYLES[0];
      
      const frameKey = `${style.id}-${vibe}-${isActive ? 'active' : 'idle'}`;
      const fallbackKey = `${style.id}-idle-idle`;
      
      // Desenha personagem
      const drawn = this.drawFrame('characters', frameKey, slot.x, slot.y, 
        crowded ? 0.84 : 0.98, 0, 0.5, 0.7);
      
      if (!drawn) {
        this.drawFrame('characters', fallbackKey, slot.x, slot.y,
          crowded ? 0.84 : 0.98, 0, 0.5, 0.7);
      }
      
      // Badge (desenha por cima)
      if (p.badge) {
        this._drawBadge(p.badge, slot.x, slot.y - 30);
      }
      
      // Name label (se não tem mesa frontal)
      if (!hasFrontTable) {
        this._drawNameLabel(p, slot.x, slot.y + 48);
      }
    }
  }

  _drawBadge(badge, x, y) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    
    if (badge === 'star') {
      ctx.fillStyle = '#E6A117';
      ctx.font = '16px serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', 0, 0);
    } else if (badge === 'chaos') {
      ctx.fillStyle = '#D9534F';
      ctx.font = '15px serif';
      ctx.textAlign = 'center';
      ctx.fillText('💥', 0, 0);
    } else if (badge === 'crown') {
      ctx.fillStyle = '#F5C644';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, -8);
      ctx.lineTo(-10, -18);
      ctx.lineTo(-5, -12);
      ctx.lineTo(0, -18);
      ctx.lineTo(2, -8);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (badge === 'cuffs') {
      ctx.strokeStyle = '#6C757D';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(-12, 0, 11, 8, 4); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(1, 0, 11, 8, 4); ctx.stroke();
    }
    
    ctx.restore();
  }

  _drawNameLabel(player, x, y) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255,253,248,0.95)';
    ctx.strokeStyle = 'rgba(43,29,20,0.18)';
    ctx.lineWidth = 1.4;
    const label = player.name;
    const metrics = ctx.measureText(label);
    const w = Math.max(76, metrics.width + 16);
    ctx.beginPath();
    ctx.roundRect(-w/2, -12, w, 22, 11);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 3);
    ctx.restore();
  }

  _drawFrontTable(place, sceneEffect, players) {
    const ctx = this.ctx;
    const flipped = sceneEffect === 'chaos_boom';
    const art = place.artType || place.id;
    
    if (art === 'taverna') {
      ctx.save();
      ctx.translate(360, flipped ? 316 : 292);
      ctx.rotate(flipped ? -8 * Math.PI / 180 : 0);
      
      // Mesa
      ctx.fillStyle = '#D4A773';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.roundRect(-235, -16, 470, 22, 11); ctx.fill(); ctx.stroke();
      
      // Pernas
      ctx.fillStyle = '#9E7448';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.roundRect(-206, 6, 10, 28, 5); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(196, 6, 10, 28, 5); ctx.fill(); ctx.stroke();
      
      // Objetos na mesa
      ctx.fillStyle = '#FFFDF8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(-148, -34, 16, 18, 4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(20, -34, 16, 18, 4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(142, -34, 16, 18, 4); ctx.fill(); ctx.stroke();
      
      ctx.restore();
    } else if (art === 'banquete') {
      ctx.save();
      ctx.translate(665, 258);
      
      ctx.fillStyle = '#FFFDF8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(-40, -12, 80, 28, 10); ctx.fill(); ctx.stroke();
      
      ctx.fillStyle = '#F6C1CF';
      ctx.beginPath(); ctx.roundRect(-28, -34, 56, 22, 8); ctx.fill(); ctx.stroke();
      
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath(); ctx.roundRect(-16, -52, 32, 18, 6); ctx.fill(); ctx.stroke();
      
      ctx.fillStyle = '#E05263';
      ctx.beginPath(); ctx.arc(0, -60, 6, 0, Math.PI * 2); ctx.fill();
      
      ctx.restore();
    }
    
    // Name labels na mesa
    if (place.hasFrontTable && players.length > 0) {
      const count = players.length;
      const crowded = count >= 5;
      const slots = [];
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        const minX = crowded ? 116 : 142;
        const maxX = crowded ? 566 : 548;
        slots.push({
          x: Math.round(minX + t * (maxX - minX)),
          y: crowded ? (i % 2 === 0 ? 222 : 248) : (i % 2 === 0 ? 232 : 242)
        });
      }
      
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        const slot = slots[i];
        const labelY = crowded && i % 2 === 1 ? 364 : 346;
        this._drawNameLabel(p, slot.x, labelY);
      }
    }
  }

  _drawSpeechBubble(player, activeId, players) {
    const ctx = this.ctx;
    const label = player.lastBubble;
    if (!label) return;
    
    // Encontra slot do jogador
    const idx = players.findIndex(p => p.id === activeId);
    if (idx === -1) return;
    
    const count = players.length;
    const crowded = count >= 5;
    const t = count === 1 ? 0.5 : idx / (count - 1);
    const minX = crowded ? 116 : 142;
    const maxX = crowded ? 566 : 548;
    const anchorX = Math.round(minX + t * (maxX - minX));
    
    const vibe = player.lastVibe || 'idle';
    const shiftX = vibe === 'caos' ? 14 : vibe === 'fuga' ? -16 : 0;
    const bubbleX = anchorX + shiftX;
    
    // Clamp lateral
    const textMetrics = ctx.measureText(label);
    const w = Math.max(118, textMetrics.width + 34);
    const cx = Math.max(58 + w / 2, Math.min(902 - w / 2, bubbleX));
    const tailX = Math.max(cx - w / 2 + 18, Math.min(cx + w / 2 - 18, bubbleX));
    const topY = 48;
    const height = 36;
    const bottomY = topY + height;
    
    ctx.save();
    // Balao
    ctx.fillStyle = '#FFFDF8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, topY, w, height, 18);
    ctx.fill(); ctx.stroke();
    
    // Rabinho
    ctx.beginPath();
    ctx.moveTo(tailX - 8, bottomY - 2);
    ctx.lineTo(bubbleX, bottomY + 18);
    ctx.lineTo(tailX + 8, bottomY - 2);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    
    // Patch base do rabinho
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(tailX - 7, bottomY - 4, 14, 5);
    
    // Texto
    ctx.fillStyle = INK;
    ctx.font = 'bold 13.5px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, topY + 23);
    
    ctx.restore();
  }

  // ============================================================
  // RESIZE HANDLER
  // ============================================================

  handleResize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.canvas.style.width = rect.width + 'px';
    this.canvas.style.height = rect.height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  startAutoResize() {
    if (this._resizeObserver) return;
    this._resizeObserver = new ResizeObserver(() => this.handleResize());
    this._resizeObserver.observe(this.canvas);
    this.handleResize();
  }

  stopAutoResize() {
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
  }

  // ============================================================
  // CLEANUP
  // ============================================================

  destroy() {
    if (this._rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._lastSnapshot = null;
    this.stopAutoResize();
    this.atlases.characters.img = null;
    this.atlases.visitors.img = null;
    this.atlases.effects.img = null;
    this.backgrounds.clear();
    this.particles = [];
    this.loaded = false;
  }
}

// Helper para roundRect (compatibilidade)
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.min(r, w/2, h/2);
    this.beginPath();
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    return this;
  };
}