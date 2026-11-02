// Atualizacao de apps via winget. Scan = somente leitura; update instala versoes novas dos pacotes escolhidos.
const { spawn } = require('child_process');

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9.+_\-]{0,127}$/;
let known = new Set();
let running = null;

function winget(args, onLine) {
  return new Promise(resolve => {
    let p;
    try { p = spawn('winget', args, { windowsHide: true }); } catch { return resolve({ code: -1, out: '', missing: true }); }
    let out = '', buf = '';
    const feed = d => {
      const s = d.toString('utf8'); out += s;
      if (onLine) { buf += s; const parts = buf.split(/\r?\n|\r/); buf = parts.pop(); parts.forEach(l => l.trim() && onLine(l)); }
    };
    p.stdout.on('data', feed); p.stderr.on('data', feed);
    p.on('error', () => resolve({ code: -1, out, missing: true }));
    p.on('close', code => resolve({ code, out, proc: p }));
    winget.current = p;
  });
}

// Tabela do winget: o cabecalho define as colunas (posicao inicial de cada palavra), em qualquer idioma.
function parse(text) {
  const lines = text.split(/\r?\n/).map(l => l.replace(/[\u0008\u001b]\[[0-9;]*m/g, ''));
  const sep = lines.findIndex(l => /^\s*[-─—]{8,}\s*$/.test(l));
  if (sep < 1) return [];
  const starts = [...lines[sep - 1].matchAll(/\S+/g)].map(m => m.index);
  if (starts.length < 4) return [];
  const cut = (l, i) => l.slice(starts[i], starts[i + 1] ?? undefined).trim();
  const pkgs = [];
  for (const l of lines.slice(sep + 1)) {
    if (!l.trim() || /^\s*\d+\s+\S+.*\S*$/.test(l) && !ID_RE.test(cut(l, 1))) continue;   // rodape "N atualizacoes disponiveis"
    const id = cut(l, 1);
    if (!ID_RE.test(id)) continue;
    pkgs.push({ name: cut(l, 0), id, version: cut(l, 2), available: cut(l, 3), source: starts.length > 4 ? cut(l, 4) : 'winget' });
  }
  return pkgs;
}

async function scan() {
  const r = await winget(['upgrade', '--accept-source-agreements', '--disable-interactivity']);
  if (r.missing) return { error: 'winget não encontrado. Instale o "Instalador de Aplicativo" pela Microsoft Store.' };
  const packages = parse(r.out);
  known = new Set(packages.map(p => p.id));
  return { packages, version: (await winget(['--version'])).out.trim() };
}

// ids precisam ter vindo de um scan; cada pacote e atualizado individualmente com progresso.
async function update(ids, emit) {
  if (running) throw new Error('Já existe uma atualização em andamento.');
  const list = ids.filter(id => ID_RE.test(id) && known.has(id));
  running = { cancelled: false };
  const results = [];
  try {
    for (const id of list) {
      if (running.cancelled) break;
      emit({ type: 'start', id });
      const r = await winget(['upgrade', '--id', id, '--exact', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'],
        l => emit({ type: 'line', id, line: l.slice(0, 200) }));
      const ok = r.code === 0;
      results.push({ id, ok, code: r.code });
      emit({ type: 'done', id, ok, code: r.code });
    }
    return { results, cancelled: running.cancelled };
  } finally { running = null; }
}

const cancel = () => { if (running) { running.cancelled = true; winget.current?.kill(); } };

module.exports = { scan, update, cancel, parse };
