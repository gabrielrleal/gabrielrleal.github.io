import {
  BOT_NAMES,
  CHARACTER_STYLES,
  getNextDestinations,
  getPlaceById,
  NIGHT_GOALS
} from './js/world-data.js';
import {
  buildComboReactionLine,
  createDirectorState,
  generateDirectedScene,
  pickFairLeadBeat,
  resolveDirectedOutcome
} from './js/story-director.js';

import { GAME_CONFIG } from './js/config.js';

const MAX_PLAYERS = GAME_CONFIG.maxPlayers;
const MIN_PLAYERS = GAME_CONFIG.minPlayers;
export const CLIMAX_CHAPTER = GAME_CONFIG.climaxChapter;

function pickRandom(list, rng) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[Math.floor(rng() * list.length)] || list[0];
}

function formatNameList(names) {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

export class StoryState {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.reset();
  }

  reset() {
    this.phase = 'lobby';
    this.players = [];
    this.castRevealIndex = 0;
    this.chapterNumber = 0;
    this.nightGoalObj = null;
    this.nightGoal = '';
    this.goalVerdict = '';
    this.currentHook = 'inicio';
    this.visitedPlaceIds = [];
    this.routeNames = [];
    this.lastIntruderId = null;
    this.director = createDirectorState();
    this.currentScene = null;
    this.nextDestinations = [];
    this.nextVotes = new Map();
    this.choices = new Map();
    this.revealBeats = [];
    this.revealIndex = 0;
    this.currentOutcome = null;
    this.leadPlayerId = null;
    this.sceneEffect = null;
    this.narration = '';
    this.chapters = [];
    this.storyTitle = '';
    this.awards = [];
  }

  addPlayer({ id, name, styleId = null, avatarPhoto = null, isBot = false }) {
    if (this.phase !== 'lobby') {
      return { ok: false, error: 'A história já começou!' };
    }
    if (this.players.length >= MAX_PLAYERS) {
      return { ok: false, error: 'Grupo cheio (máximo 6 pessoas).' };
    }
    const cleanName = String(name || '').replace(/[<>]/g, '').trim().slice(0, 14);
    if (!cleanName) {
      return { ok: false, error: 'Digite seu nome.' };
    }
    if (this.players.some(p => p.name.toLowerCase() === cleanName.toLowerCase())) {
      return { ok: false, error: 'Já existe alguém com esse nome!' };
    }

    const style =
      CHARACTER_STYLES.find(s => s.id === styleId) ||
      CHARACTER_STYLES[this.players.length % CHARACTER_STYLES.length];

    const player = {
      id: id || `p_${this.players.length + 1}`,
      name: cleanName,
      styleId: style.id,
      color: style.color,
      accent: style.accent,
      accessory: style.accessory,
      avatarPhoto: typeof avatarPhoto === 'string' && avatarPhoto.startsWith('data:image/') ? avatarPhoto : null,
      badge: null,
      isBot: Boolean(isBot),
      connected: true,
      isLeader: this.players.length === 0,
      lastVibe: null,
      lastBubble: '',
      memories: [],
      vibeCounts: { caos: 0, charme: 0, fuga: 0, drama: 0 }
    };

    this.players.push(player);
    return { ok: true, player };
  }

  removePlayer(playerId) {
    const idx = this.players.findIndex(p => p.id === playerId);
    if (idx === -1) return false;
    this.players.splice(idx, 1);
    this.choices.delete(playerId);
    this.nextVotes.delete(playerId);
    if (this.players.length > 0 && !this.players.some(p => p.isLeader)) {
      const nextLeader =
        this.players.find(p => !p.isBot && p.connected !== false) ||
        this.players.find(p => !p.isBot) ||
        this.players[0];
      nextLeader.isLeader = true;
    }
    return true;
  }

  fillWithBots(targetCount = 4) {
    const cap = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, targetCount));
    let seq = 1;
    for (const botName of BOT_NAMES) {
      if (this.players.length >= cap) break;
      if (this.players.some(p => p.name.toLowerCase() === botName.toLowerCase())) continue;
      this.addPlayer({
        id: `bot_${seq}_${botName.toLowerCase()}`,
        name: botName,
        isBot: true
      });
      seq += 1;
    }
  }

  startStory() {
    if (this.players.length < MIN_PLAYERS) {
      return { ok: false, error: 'Precisa de pelo menos 2 pessoas para começar!' };
    }
    this.phase = 'intro_title';
    this.castRevealIndex = 0;
    this.chapterNumber = 0;
    this.nightGoalObj = pickRandom(NIGHT_GOALS, this.rng) || NIGHT_GOALS[0];
    this.nightGoal = this.nightGoalObj.text;
    this.goalVerdict = '';
    this.currentHook = 'inicio';
    this.visitedPlaceIds = [];
    this.routeNames = [];
    this.lastIntruderId = null;
    this.director = createDirectorState();
    this.nextDestinations = [];
    this.nextVotes.clear();
    this.chapters = [];
    this.narration = '';
    for (const p of this.players) {
      p.badge = null;
      p.memories = [];
      p.vibeCounts = { caos: 0, charme: 0, fuga: 0, drama: 0 };
    }
    return { ok: true, nightGoal: this.nightGoal };
  }

  advanceIntro() {
    if (this.phase === 'intro_title') {
      this.phase = 'intro_cast';
      this.castRevealIndex = 0;
      this.narration = `Era uma vez um grupo de ${this.players.length} pessoas que ${this.nightGoal.charAt(0).toLowerCase()}${this.nightGoal.slice(1)}...`;
      return { ok: true, phase: this.phase, castRevealIndex: 0 };
    }

    if (this.phase === 'intro_cast') {
      if (this.castRevealIndex < this.players.length) {
        this.castRevealIndex += 1;
        const shown = this.players.slice(0, this.castRevealIndex).map(p => p.name);
        this.narration = `Formado por: ${formatNameList(shown)}.`;
        return { ok: true, phase: this.phase, castRevealIndex: this.castRevealIndex };
      }
      return this.startNextChapter('taverna');
    }

    return { ok: false, error: 'Não está na abertura.' };
  }

  skipIntro() {
    if (this.phase !== 'intro_title' && this.phase !== 'intro_cast') {
      return { ok: false, error: 'Não está na abertura.' };
    }
    return this.startNextChapter('taverna');
  }

  startNextChapter(targetPlaceId = null) {
    let resolvedPlaceId = targetPlaceId;
    if (this.chapterNumber === 0) {
      resolvedPlaceId = targetPlaceId || 'taverna';
    } else if (this.nextDestinations.length > 0) {
      const allowed = this.nextDestinations.find(d => d.id === targetPlaceId);
      resolvedPlaceId = allowed ? allowed.id : this.nextDestinations[0].id;
    } else {
      resolvedPlaceId = targetPlaceId || 'taverna';
    }

    const place = getPlaceById(resolvedPlaceId);
    this.chapterNumber += 1;
    this.visitedPlaceIds.push(place.id);
    this.routeNames.push(place.shortName);

    const scene = generateDirectedScene({
      placeId: place.id,
      chapterNumber: this.chapterNumber,
      previousHook: this.currentHook,
      lastIntruderId: this.lastIntruderId,
      players: this.players,
      director: this.director,
      rng: this.rng
    });

    this.currentScene = scene;
    this.lastIntruderId = scene.intruder.id;
    this.nextDestinations = [];
    this.nextVotes.clear();
    this.choices.clear();
    this.revealBeats = [];
    this.revealIndex = 0;
    this.currentOutcome = null;
    this.leadPlayerId = null;
    this.sceneEffect = null;
    for (const p of this.players) {
      p.lastVibe = null;
      p.lastBubble = '';
    }

    this.phase = 'scene_setup';
    this.narration = scene.setup;
    return {
      ok: true,
      phase: this.phase,
      chapterNumber: this.chapterNumber,
      placeId: place.id,
      intruderId: scene.intruder.id
    };
  }

  getOptionsForPlayer(playerId) {
    if (!this.currentScene) return [];
    return this.currentScene.optionsByPlayer?.[playerId] || this.currentScene.options || [];
  }

  openChoices() {
    if (this.phase !== 'scene_setup') {
      return { ok: false, error: 'Cena ainda não está pronta.' };
    }
    this.phase = 'scene_choose';
    this.narration = 'O que cada um faz? Escolham no celular!';
    return { ok: true, phase: this.phase };
  }

  submitChoice(playerId, optionId) {
    if (this.phase !== 'scene_choose') {
      return { ok: false, error: 'Aguarde o momento de escolher.' };
    }
    const player = this.players.find(p => p.id === playerId);
    if (!player) return { ok: false, error: 'Jogador não encontrado.' };
    const opts = this.getOptionsForPlayer(playerId);
    const opt = opts.find(o => o.id === optionId);
    if (!opt) return { ok: false, error: 'Escolha inválida.' };

    this.choices.set(playerId, opt.id);
    const allReady = this.players.length > 0 && this.players.every(p => this.choices.has(p.id));
    return { ok: true, allReady };
  }

  fillMissingChoices() {
    if (!this.currentScene) return;
    for (const p of this.players) {
      if (this.choices.has(p.id)) continue;
      const opts = this.getOptionsForPlayer(p.id);
      const opt = pickRandom(opts, this.rng);
      if (opt) this.choices.set(p.id, opt.id);
    }
  }

  beginReveal() {
    if (this.phase !== 'scene_choose' || !this.currentScene) {
      return { ok: false, error: 'Não está na fase de escolha.' };
    }
    this.fillMissingChoices();

    const vibeTally = { caos: 0, charme: 0, fuga: 0, drama: 0 };
    const seenVibeLead = {};
    const seenVibeCount = {};

    this.revealBeats = this.players.map(p => {
      const opts = this.getOptionsForPlayer(p.id);
      const optId = this.choices.get(p.id);
      const opt = opts.find(o => o.id === optId) || opts[0];
      vibeTally[opt.vibe] = (vibeTally[opt.vibe] || 0) + 1;
      p.vibeCounts[opt.vibe] = (p.vibeCounts[opt.vibe] || 0) + 1;
      if (opt.memoryTag) p.memories.push(opt.memoryTag);

      // Evita repetir a mesma frase quando 2+ amigos escolhem a mesma vibe!
      seenVibeCount[opt.vibe] = (seenVibeCount[opt.vibe] || 0) + 1;
      let text;
      let actionPast = opt.actionPast || opt.memoryTag || '';
      if (seenVibeCount[opt.vibe] === 1) {
        seenVibeLead[opt.vibe] = p.name;
        text = opt.reactionLine.replace('{name}', p.name);
      } else {
        text = buildComboReactionLine(opt.vibe, {
          name: p.name,
          prevName: seenVibeLead[opt.vibe],
          defName: this.currentScene.intruder.defName,
          repeatIndex: seenVibeCount[opt.vibe] - 1
        });
        const comboPast = {
          caos: 'aumentou a bagunça',
          charme: `ajudou a dobrar ${this.currentScene.intruder.defName}`,
          fuga: 'saiu de fininho assobiando',
          drama: 'roubou o espetáculo no improviso'
        };
        actionPast = comboPast[opt.vibe] || actionPast;
      }

      return {
        playerId: p.id,
        name: p.name,
        optionId: opt.id,
        vibe: opt.vibe,
        bubble: opt.bubble,
        actionPast,
        text
      };
    });

    const dominantVibe = Object.entries(vibeTally).sort((a, b) => b[1] - a[1])[0]?.[0] || 'caos';
    const leadBeat = pickFairLeadBeat(this.revealBeats, dominantVibe, this.director);
    const allyBeat =
      this.revealBeats.find(b => b.vibe === dominantVibe && b.playerId !== leadBeat?.playerId) || null;
    const minorityPool = this.revealBeats.filter(b => b.vibe !== dominantVibe);
    const counts = this.director.spotlightCounts || {};
    const contrastBeat =
      minorityPool.sort((a, b) => {
        // Ações de caos na minoria (ex: abrir celas / derrubar barraca) nunca passam despercebidas!
        const aChaos = a.vibe === 'caos' ? -1 : 0;
        const bChaos = b.vibe === 'caos' ? -1 : 0;
        if (aChaos !== bChaos) return aChaos - bChaos;
        return (counts[a.playerId] || 0) - (counts[b.playerId] || 0);
      })[0] || null;
    if (contrastBeat) {
      counts[contrastBeat.playerId] = (counts[contrastBeat.playerId] || 0) + 0.5;
    }
    this.leadPlayerId = leadBeat?.playerId || null;

    // PLOT TWIST (#1 Erro de Predição): ordena a revelação deixando POR ÚLTIMO
    // quem escolheu a opção mais diferente/minoritária do grupo!
    const majorityBeats = this.revealBeats.filter(b => b.vibe === dominantVibe);
    const otherMinorityBeats = this.revealBeats.filter(
      b => b.vibe !== dominantVibe && b.playerId !== contrastBeat?.playerId
    );
    this.revealBeats = [
      ...majorityBeats,
      ...otherMinorityBeats,
      ...(contrastBeat ? [contrastBeat] : [])
    ];

    this.currentOutcome = resolveDirectedOutcome({
      place: this.currentScene.place,
      intruder: this.currentScene.intruder,
      dominantVibe,
      leadBeat,
      allyBeat,
      contrastBeat,
      chapterNumber: this.chapterNumber,
      director: this.director,
      rng: this.rng
    });

    this.phase = 'scene_reveal';
    this.revealIndex = 0;
    return this.advanceReveal();
  }

  advanceReveal() {
    if (this.phase !== 'scene_reveal') {
      return { ok: false, error: 'Não está revelando a cena.' };
    }

    if (this.revealIndex < this.revealBeats.length) {
      const beat = this.revealBeats[this.revealIndex];
      this.revealIndex += 1;
      const actor = this.players.find(p => p.id === beat.playerId);
      if (actor) {
        actor.lastVibe = beat.vibe;
        actor.lastBubble = beat.bubble;
      }
      this.narration = beat.text;
      return { ok: true, phase: 'scene_reveal', beat, isOutcome: false };
    }

    if (this.currentOutcome?.leadBadge && this.leadPlayerId) {
      const lead = this.players.find(p => p.id === this.leadPlayerId);
      if (lead) lead.badge = this.currentOutcome.leadBadge;
    }

    this.sceneEffect = this.currentOutcome.sceneEffect;
    this.currentHook = this.currentOutcome.hook;
    this.narration = this.currentOutcome.ending;
    this.nextDestinations = getNextDestinations(this.currentScene.place, {
      forcedNextPlaceId: this.currentOutcome.forcedNextPlaceId,
      visitedPlaceIds: this.visitedPlaceIds,
      heat: this.director.metrics.heat,
      rng: this.rng
    });
    this.nextVotes.clear();
    this.phase = 'chapter_end';

    this.chapters.push({
      number: this.chapterNumber,
      placeId: this.currentScene.place.id,
      title: this.currentScene.title,
      intruderName: this.currentScene.intruder.shortName,
      leadPlayerId: this.leadPlayerId,
      roll: this.currentOutcome.roll,
      rollTier: this.currentOutcome.rollTier,
      reactions: this.revealBeats.map(b => b.text),
      endingText: this.currentOutcome.ending,
      vibe: this.currentOutcome.vibe,
      titleSnippet: this.currentOutcome.titleSnippet
    });

    return {
      ok: true,
      phase: 'chapter_end',
      outcome: this.currentOutcome,
      nextDestinations: this.nextDestinations,
      isOutcome: true
    };
  }

  submitNextVote(playerId, targetId) {
    if (this.phase !== 'chapter_end') {
      return { ok: false, error: 'Não está na votação de destino.' };
    }
    const player = this.players.find(p => p.id === playerId);
    if (!player) return { ok: false, error: 'Jogador não encontrado.' };
    const valid =
      targetId === '__finish__' || this.nextDestinations.some(d => d.id === targetId);
    if (!valid) return { ok: false, error: 'Destino inválido.' };

    this.nextVotes.set(playerId, targetId);
    const humans = this.players.filter(p => !p.isBot);
    const voters = humans.length > 0 ? humans : this.players;
    const allVoted = voters.every(p => this.nextVotes.has(p.id));
    return { ok: true, allVoted };
  }

  resolveNextVote() {
    if (this.phase !== 'chapter_end') return { ok: false };
    const tally = new Map();
    for (const targetId of this.nextVotes.values()) {
      tally.set(targetId, (tally.get(targetId) || 0) + 1);
    }
    const sorted = Array.from(tally.entries()).sort((a, b) => b[1] - a[1]);
    const winner = sorted[0]?.[0] || this.nextDestinations[0]?.id || '__finish__';
    if (winner === '__finish__') {
      return this.finishStory();
    }
    return this.startNextChapter(winner);
  }

  finishStory() {
    this.phase = 'chronicle';
    const first = this.chapters[0];
    const second =
      [...this.chapters]
        .reverse()
        .find(
          ch =>
            ch !== first &&
            ch.titleSnippet !== first?.titleSnippet &&
            ch.leadPlayerId !== first?.leadPlayerId
        ) ||
      [...this.chapters]
        .reverse()
        .find(ch => ch !== first && ch.titleSnippet !== first?.titleSnippet);

    if (first && second) {
      this.storyTitle = `O Dia em que ${first.titleSnippet} e ${second.titleSnippet}`;
    } else if (first) {
      this.storyTitle = `O Dia em que ${first.titleSnippet}`;
    } else {
      this.storyTitle = 'Um Dia Inesquecível';
    }

    if (this.nightGoalObj) {
      const wasChaotic = this.director.metrics.chaos >= 2 || this.director.metrics.heat >= 2;
      this.goalVerdict = wasChaotic ? this.nightGoalObj.verdictChaos : this.nightGoalObj.verdictCalm;
    }

    // 1 prêmio exclusivo alinhado à vibe dominante de cada amigo!
    const awards = [];
    const usedTitles = new Set();
    const titleByVibe = {
      caos: '💥 Agente do Caos',
      charme: '🥂 Lábia de Ouro',
      fuga: '🙈 Mestre do Sumiço',
      drama: '🎭 Estrela do Palco'
    };
    const reasonByVibe = {
      caos: n => `${n}x caos`,
      charme: n => `${n}x lábia`,
      fuga: n => `${n}x fuga`,
      drama: n => `${n}x drama`
    };
    const fallbackTitles = ['🌟 Alma do Grupo', '🧭 Sobrevivente do Caos', '🎲 Fator Surpresa'];
    let fbIdx = 0;

    for (const p of this.players) {
      const rankedVibes = Object.entries(p.vibeCounts || {})
        .filter(([, count]) => count > 0)
        .sort((a, b) => b[1] - a[1]);
      const chosen = rankedVibes.find(([v]) => !usedTitles.has(titleByVibe[v]));
      if (chosen) {
        const title = titleByVibe[chosen[0]];
        usedTitles.add(title);
        awards.push({ title, player: p.name, detail: reasonByVibe[chosen[0]](chosen[1]) });
      } else {
        awards.push({ title: fallbackTitles[fbIdx % fallbackTitles.length], player: p.name, detail: 'presença VIP' });
        fbIdx += 1;
      }
    }

    const socialEvents = this.director?.socialEvents || [];
    const betrayal = socialEvents.find(e => e.reason === 'traição');
    if (betrayal) {
      awards.push({
        title: '🗡️ Maior Traição',
        player: betrayal.actorB,
        detail: `estragou o plano de ${betrayal.actorA}`
      });
    }
    const abandon = socialEvents.find(e => e.reason === 'abandono');
    if (abandon) {
      awards.push({
        title: '🏃 Rei do Abandono',
        player: abandon.actorB,
        detail: `deixou ${abandon.actorA} na mão`
      });
    }

    this.awards = awards;
    this.narration = this.goalVerdict || 'E assim terminou mais uma história inesquecível.';
    return { ok: true, phase: 'chronicle', storyTitle: this.storyTitle };
  }

  buildShareableText() {
    const names = formatNameList(this.players.map(p => p.name));
    const route = this.routeNames.join(' → ');
    const lines = [
      `📖 ${this.storyTitle || 'Era Uma Vez... o Caos'}`,
      this.nightGoal ? `🎯 Objetivo original: ${this.nightGoal}` : '',
      `👥 Elenco: ${names}`,
      route ? `🗺️ Rota: ${route}` : '',
      ''
    ].filter((line, idx, arr) => idx === arr.length - 1 || line !== '');

    for (const ch of this.chapters) {
      lines.push(`— Cap. ${ch.number}: ${ch.title}`);
      lines.push(ch.endingText);
      lines.push('');
    }
    if (this.goalVerdict) {
      lines.push(`✨ ${this.goalVerdict}`);
      lines.push('');
    }
    if (this.awards.length > 0) {
      lines.push('🏆 Destaques:');
      for (const a of this.awards) {
        lines.push(`${a.title}: ${a.player}`);
      }
    }
    return lines.join('\n').trim();
  }

  getSnapshot() {
    const voteCounts = {};
    for (const targetId of this.nextVotes.values()) {
      voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
    }

    return {
      phase: this.phase,
      nightGoal: this.nightGoal,
      goalVerdict: this.goalVerdict,
      players: this.players,
      castRevealIndex: this.castRevealIndex,
      chapterNumber: this.chapterNumber,
      isClimaxMoment: this.chapterNumber >= CLIMAX_CHAPTER,
      currentHook: this.currentHook,
      routeNames: this.routeNames,
      scene: this.currentScene
        ? {
            id: this.currentScene.id,
            title: this.currentScene.title,
            archetype: this.currentScene.archetype,
            weather: this.currentScene.weather,
            showWantedPoster: Boolean(this.currentScene.showWantedPoster),
            place: this.currentScene.place,
            intruder: this.currentScene.intruder,
            options: this.currentScene.options,
            optionsByPlayer: this.currentScene.optionsByPlayer
          }
        : null,
      dominantVibe: this.currentOutcome?.vibe || null,
      lastRoll:
        this.phase === 'chapter_end' && this.currentOutcome?.roll
          ? { value: this.currentOutcome.roll, tier: this.currentOutcome.rollTier }
          : null,
      nextDestinations: this.nextDestinations,
      nextVoteCounts: voteCounts,
      votedPlayerIds: Array.from(this.nextVotes.keys()),
      chosenPlayerIds: Array.from(this.choices.keys()),
      revealIndex: this.revealIndex,
      activeRevealPlayerId:
        this.phase === 'scene_reveal' && this.revealIndex > 0
          ? this.revealBeats[this.revealIndex - 1]?.playerId || null
          : null,
      sceneEffect: this.sceneEffect,
      narration: this.narration,
      chapters: this.chapters,
      storyTitle: this.storyTitle,
      awards: this.awards,
      shareText: this.phase === 'chronicle' ? this.buildShareableText() : ''
    };
  }

  toJSON() {
    return {
      version: 1,
      phase: this.phase,
      players: this.players,
      castRevealIndex: this.castRevealIndex,
      chapterNumber: this.chapterNumber,
      nightGoalObj: this.nightGoalObj,
      nightGoal: this.nightGoal,
      goalVerdict: this.goalVerdict,
      currentHook: this.currentHook,
      director: this.director,
      currentScene: this.currentScene,
      choices: Array.from(this.choices.entries()),
      revealBeats: this.revealBeats,
      revealIndex: this.revealIndex,
      currentOutcome: this.currentOutcome,
      nextDestinations: this.nextDestinations,
      nextVotes: Array.from(this.nextVotes.entries()),
      visitedPlaceIds: this.visitedPlaceIds,
      routeNames: this.routeNames,
      chapters: this.chapters,
      storyTitle: this.storyTitle,
      awards: this.awards,
      narration: this.narration,
      sceneEffect: this.sceneEffect
    };
  }

  static fromJSON(json, rng = Math.random) {
    if (!json || typeof json !== 'object' || json.version !== 1) return null;
    const state = new StoryState(rng);
    state.phase = json.phase || 'lobby';
    state.players = Array.isArray(json.players) ? json.players : [];
    state.castRevealIndex = json.castRevealIndex || 0;
    state.chapterNumber = json.chapterNumber || 0;
    state.nightGoalObj = json.nightGoalObj || null;
    state.nightGoal = json.nightGoal || '';
    state.goalVerdict = json.goalVerdict || '';
    state.currentHook = json.currentHook || 'inicio';
    state.director = json.director || createDirectorState();
    state.currentScene = json.currentScene || null;
    state.choices = new Map(Array.isArray(json.choices) ? json.choices : []);
    state.revealBeats = Array.isArray(json.revealBeats) ? json.revealBeats : [];
    state.revealIndex = json.revealIndex || 0;
    state.currentOutcome = json.currentOutcome || null;
    state.nextDestinations = Array.isArray(json.nextDestinations) ? json.nextDestinations : [];
    state.nextVotes = new Map(Array.isArray(json.nextVotes) ? json.nextVotes : []);
    state.visitedPlaceIds = Array.isArray(json.visitedPlaceIds) ? json.visitedPlaceIds : [];
    state.routeNames = Array.isArray(json.routeNames) ? json.routeNames : [];
    state.chapters = Array.isArray(json.chapters) ? json.chapters : [];
    state.storyTitle = json.storyTitle || '';
    state.awards = Array.isArray(json.awards) ? json.awards : [];
    state.narration = json.narration || '';
    state.sceneEffect = json.sceneEffect || null;
    return state;
  }

  saveToStorage(key = 'arcana_euv_campaign') {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, JSON.stringify(this.toJSON()));
    return true;
  }

  static loadFromStorage(key = 'arcana_euv_campaign', rng = Math.random) {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    try {
      return StoryState.fromJSON(JSON.parse(raw), rng);
    } catch {
      return null;
    }
  }

  static hasSavedCampaign(key = 'arcana_euv_campaign') {
    if (typeof localStorage === 'undefined') return false;
    const loaded = StoryState.loadFromStorage(key);
    return Boolean(loaded && loaded.phase !== 'lobby' && loaded.phase !== 'chronicle');
  }

  static clearStorage(key = 'arcana_euv_campaign') {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  }
}

export const MasmorraState = StoryState;
