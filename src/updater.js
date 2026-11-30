// Atualizar o próprio Alchemy Tweaks, como no AuGPT. As versões saem como Releases do GitHub, publicadas pelo
// .github/workflows/lancamento.yml a cada tag v*. O app só confere e avisa; baixar e instalar é no clique.
// O instalador baixado tem o SHA-512 e o tamanho conferidos contra o latest.yml da mesma versão antes de rodar.
// (Isso garante que o arquivo chegou inteiro e é o publicado; não substitui uma assinatura digital.)
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');

const REPO = 'D4v1K1ngg/alchemy-tweaks';
// o latest.yml da Release mais nova é um download comum do GitHub, sem o limite de consultas da API
const BASE = `https://github.com/${REPO}/releases`;
const VERSION = /^\d+\.\d+\.\d+$/;

function newer(a, b) {
  const parts = v => { const p = String(v || '').replace(/^v/, '').split(/[.-]/); return [0, 1, 2].map(i => parseInt(p[i], 10) || 0); };
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// versão e instalador (nome, SHA-512 em base64, tamanho); nomes fora do esperado são recusados
function readYml(text) {
  const t = String(text || '');
  const version = /^version:\s*['"]?([^\s'"]+)/m.exec(t)?.[1], file = /^path:\s*(\S+)\s*$/m.exec(t)?.[1], sha512 = /^sha512:\s*(\S+)\s*$/m.exec(t)?.[1];
  const size = Number(/^\s+size:\s*(\d+)\s*$/m.exec(t)?.[1]) || null;
  if (!VERSION.test(version || '') || file !== `AlchemyTweaks-Setup-${version}.exe` || !sha512) return null;
  return { version, file, sha512, size };
}

const get = (fetcher, url, ms) => fetcher(url, { signal: AbortSignal.timeout(ms), headers: { 'User-Agent': 'AlchemyTweaks' }, redirect: 'follow' });
const web = (...a) => fetch(...a);

// a versão publicada mais nova e se ela é mais nova que a instalada
async function check({ current, fetcher = web } = {}) {
  const r = await get(fetcher, `${BASE}/latest/download/latest.yml`, 15000);
  if (r.status === 404) return { available: false, current, version: null, reason: 'nenhuma versão publicada ainda' };
  if (!r.ok) throw new Error(`o GitHub respondeu HTTP ${r.status}`);
  const yml = readYml(await r.text());
  if (!yml) throw new Error('não consegui ler o latest.yml da versão mais nova');
  const tag = `v${yml.version}`;
  return { current, version: yml.version, available: newer(yml.version, current), page: `${BASE}/tag/${tag}`, installer: `${BASE}/download/${tag}/${yml.file}`, yml };
}

// baixa o instalador, confere SHA-512 e tamanho e devolve o caminho do .exe numa pasta nova
async function download(info, { dir = os.tmpdir(), fetcher = web, emit = () => {} } = {}) {
  const yml = info?.yml;
  if (!info?.installer || !yml) throw new Error('esta versão não tem o instalador publicado');
  emit({ text: `Baixando a versão ${info.version}…`, pct: 0 });
  const r = await get(fetcher, info.installer, 15 * 60 * 1000);
  if (!r.ok) throw new Error(`o download falhou (HTTP ${r.status})`);
  const total = Number(r.headers.get('content-length')) || yml.size || 0, chunks = [];
  let got = 0, last = -1;
  for await (const c of r.body) {
    chunks.push(Buffer.from(c)); got += c.length;
    if (got > 600 * 2 ** 20) throw new Error('o arquivo é grande demais para ser o instalador — nada foi instalado');
    const pct = total ? Math.floor(got / total * 100) : 0;
    if (pct !== last) emit({ text: `Baixando a versão ${info.version}… ${pct}%`, pct: (last = pct) });
  }
  const bin = Buffer.concat(chunks);
  if (yml.size && bin.length !== yml.size) throw new Error('o tamanho do arquivo baixado não confere com o publicado — nada foi instalado');
  if (crypto.createHash('sha512').update(bin).digest('base64') !== yml.sha512) throw new Error('o SHA-512 do instalador não confere com o publicado — nada foi instalado');
  const target = path.join(fs.mkdtempSync(path.join(dir, 'alchemy-atualizacao-')), yml.file);
  fs.writeFileSync(target, bin);
  emit({ text: 'Download conferido. Abrindo o instalador…', pct: 100 });
  return target;
}

// novidades (data/novidades.json, uma entrada por versão): as versões depois de `from` até `to`; sem `from`, só a `to`
const notesBetween = (list, from, to) => (Array.isArray(list) ? list : []).filter(n => n?.versao && !newer(n.versao, to) && (from ? newer(n.versao, from) : n.versao === to));
async function remoteNotes(version, { fetcher = web } = {}) {
  if (!VERSION.test(String(version))) throw new Error('versão inválida');
  const r = await get(fetcher, `https://raw.githubusercontent.com/${REPO}/v${version}/data/novidades.json`, 10000);
  if (!r.ok) throw new Error(`o GitHub respondeu HTTP ${r.status}`);
  return r.json();
}

module.exports = { REPO, BASE, newer, readYml, check, download, notesBetween, remoteNotes };
