/**
 * Configuração centralizada e parametrizável do jogo "Era Uma Vez... o Caos".
 * Ajuste os valores abaixo para personalizar regras de partida, limites e tempos de leitura.
 */
export const GAME_CONFIG = {
  // Regras da partida (campanha em 3 atos: Ato I 1-2, Ato II 3-4, Ato III 5-6)
  minPlayers: 2,
  maxPlayers: 6,
  climaxChapter: 6,

  // Rede / Sala (PeerJS)
  peerPrefix: 'arcana-euv-',
  roomCodeLength: 4,
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    },
    {
      urls: 'turns:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    }
  ],

  // Tempos de leitura e ritmo na TV (em milissegundos ou segundos)
  timers: {
    introTitleMs: 4000,
    introCastStepMs: 2000,
    introCastDoneMs: 3500,
    sceneSetupMs: 7000,
    sceneChooseSeconds: 30,
    sceneChooseBotsOnlyMs: 2500,
    sceneRevealMs: 5500,
    chapterEndVoteMs: 25000,
    countdownTickWarningSeconds: 5
  }
};
