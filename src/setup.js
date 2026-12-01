// Perfil pessoal (.alchemy) e plano de configuracao do PC: exporta o que voce usa hoje (tweaks, apps, Modo Jogo) e, num PC novo,
// monta um plano REVISAVEL (cada etapa/item com interruptor) antes de aplicar qualquer coisa. Aqui nao se executa nada: so dados.
const { byId } = require('./engine');
const { recommend } = require('./recommend');

const FORMAT = 'alchemy-profile', VERSION = 1;
const APP_RE = /^[A-Za-z0-9][A-Za-z0-9.+_\-]{0,127}$/, GAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.()+\-]{0,80}$/;
const list = (a, re, max) => [...new Set((Array.isArray(a) ? a : []).map(String).filter(x => re.test(x)))].slice(0, max);

function build({ tweaks = [], apps = [], gamemode = null, machine = null, appVersion = '' }) {
  return {
    format: FORMAT, version: VERSION, createdAt: new Date().toISOString(), appVersion,
    from: machine && { model: machine.model, cpu: machine.cpu, gpu: machine.gpu, type: machine.type, ramGB: machine.ramGB },
    tweaks: list(tweaks, /^\d{1,4}$/, 400).filter(id => byId.has(id)),
    apps: list(apps, APP_RE, 400),
    gamemode: gamemode && { games: list(gamemode.games, GAME_RE, 100), reduce: list(gamemode.reduce, GAME_RE, 100), priority: !!gamemode.priority, reduceBackground: !!gamemode.reduceBackground, powerPlan: !!gamemode.powerPlan, purge: !!gamemode.purge },
  };
}

// arquivo de fora = dado nao confiavel: so passa o que tem formato conhecido (ids de tweak existentes, ids de app, nomes de exe)
function validate(raw) {
  let o = raw; if (typeof raw === 'string') { try { o = JSON.parse(raw); } catch { return { ok: false, error: 'Arquivo inválido: não é JSON.' }; } }
  if (!o || o.format !== FORMAT) return { ok: false, error: 'Este arquivo não é um perfil do Alchemy Tweaks.' };
  if (o.version > VERSION) return { ok: false, error: 'Perfil criado por uma versão mais nova do app. Atualize o Alchemy Tweaks.' };
  const f = o.from, profile = build({ tweaks: o.tweaks, apps: o.apps, gamemode: o.gamemode });
  profile.createdAt = String(o.createdAt || '').slice(0, 30);
  profile.from = f && { model: String(f.model || '').slice(0, 80), cpu: String(f.cpu || '').slice(0, 80), gpu: String(f.gpu || '').slice(0, 80), type: String(f.type || '').slice(0, 20) };
  return { ok: true, profile };
}

// plano: cada etapa traz itens com `on` (vem marcado) e `why` (motivo de nao vir marcado)
function plan(profile, { applied = {}, machine = null } = {}) {
  const rec = machine ? recommend(machine, []) : null, skipHw = new Map((rec?.exclude || []).map(e => [String(e.id), e.why]));
  const tweaks = profile.tweaks.map(id => {
    const t = byId.get(id);
    if (applied[id]) return { id, nome: t.nome, risk: t.risk, on: false, state: 'applied', why: 'Já aplicado neste PC.' };
    if (t.evidence === 'harmful') return { id, nome: t.nome, risk: t.risk, on: false, state: 'harmful', why: 'Não recomendado: reduz segurança, diagnóstico ou compatibilidade.' };
    if (skipHw.has(id)) return { id, nome: t.nome, risk: t.risk, on: false, state: 'hw', why: `Não recomendado neste hardware: ${skipHw.get(id)}` };
    return { id, nome: t.nome, risk: t.risk, on: true, state: 'new' };
  });
  const steps = [
    { id: 'restore', label: 'Criar ponto de restauração do sistema', items: [{ id: 'restore', nome: 'Ponto de restauração', on: true }] },
    { id: 'tweaks', label: 'Aplicar tweaks do perfil', items: tweaks },
    { id: 'apps', label: 'Instalar apps (winget)', items: profile.apps.map(id => ({ id, nome: id, on: true })) },
    profile.gamemode && { id: 'gamemode', label: 'Restaurar configuração do Modo Jogo', items: [{ id: 'gamemode', nome: `${profile.gamemode.games.length} jogo(s) adicionados, ${profile.gamemode.reduce.length} app(s) de segundo plano`, on: true }] },
  ].filter(Boolean).filter(s => s.items.length);
  return { steps, notes: rec ? rec.notes.slice(0, 1) : [], from: profile.from || null };
}

module.exports = { FORMAT, VERSION, build, validate, plan };
