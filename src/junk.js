// Arquivos descartáveis que o Check-up pode apagar. A mesma varredura mede e apaga, então o tamanho mostrado antes
// é exatamente o que sai. Nunca segue atalhos ou junções e só toca em arquivos parados há mais de um dia.
const fs = require('fs'), os = require('os'), path = require('path');
const DAY = 86400000;
// uma variável TEMP apontando para uma pasta qualquer não pode virar alvo de limpeza
const isTemp = d => /[\\/]te?mp([\\/]\d+)?[\\/]?$/i.test(d);

function categories(env = process.env) {
  const L = env.LOCALAPPDATA || '', W = env.SystemRoot || 'C:\\Windows', PD = env.ProgramData || 'C:\\ProgramData';
  const list = [
    { id: 'temp', title: 'Arquivos temporários', why: 'Sobras de instalações e programas.', dirs: [env.TEMP || os.tmpdir(), path.join(W, 'Temp')].filter(isTemp) },
    { id: 'update', title: 'Downloads antigos do Windows Update', why: 'Instaladores de atualizações já baixados; o Windows baixa de novo se precisar.', dirs: [path.join(W, 'SoftwareDistribution', 'Download')] },
    { id: 'errors', title: 'Relatórios de erro e despejos de falha', why: 'Se o PC anda travando, guarde-os: são pistas para investigar.', dirs: [path.join(PD, 'Microsoft', 'Windows', 'WER'), path.join(W, 'Minidump')] },
    { id: 'shaders', title: 'Cache de shaders da placa de vídeo', why: 'Resolve travadas depois de trocar de driver; o primeiro carregamento dos jogos fica mais lento.', dirs: L ? ['NVIDIA\\DXCache', 'NVIDIA\\GLCache', 'AMD\\DxCache', 'AMD\\VkCache'].map(p => path.join(L, ...p.split('\\'))) : [] },
  ];
  return list.map(c => ({ ...c, dirs: [...new Set(c.dirs.filter(d => d && path.isAbsolute(d) && path.parse(d).root !== path.resolve(d)).map(d => path.resolve(d)))] }));
}

// percorre as pastas; remove = false só mede. Para no orçamento de tempo (medida parcial é avisada).
async function walk(dirs, { remove = false, now = Date.now(), minAge = DAY, ms = 60000, cancelled = () => false } = {}) {
  const end = Date.now() + ms; let bytes = 0, files = 0, failed = 0, partial = false;
  async function visit(dir, isRoot) {
    if (cancelled() || Date.now() > end) { partial = true; return; }
    let st; try { st = await fs.promises.lstat(dir); } catch { return; }
    if (!st.isDirectory() || st.isSymbolicLink()) return;
    let ents; try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { await visit(p, false); continue; }
      if (!e.isFile()) continue;
      try {
        const s = await fs.promises.lstat(p);
        if (now - Math.max(s.mtimeMs, s.birthtimeMs) < minAge) continue;
        if (remove) await fs.promises.unlink(p);
        bytes += s.size; files++;
      } catch { failed++; }   // em uso ou sem permissão: fica
    }
    if (remove && !isRoot) await fs.promises.rmdir(dir).catch(() => {});   // só sai se ficou vazia
  }
  for (const d of dirs) await visit(d, true);
  return { bytes, files, failed, partial };
}

async function measure(opts = {}) {
  const out = [];
  for (const c of categories(opts.env)) out.push({ ...c, ...(await walk(c.dirs, { ms: 20000, ...opts })) });
  return out;
}
const clean = (id, opts = {}) => { const c = categories(opts.env).find(x => x.id === id); if (!c) throw new Error('Categoria de limpeza desconhecida.'); return walk(c.dirs, { ms: 300000, ...opts, remove: true }); };

module.exports = { categories, walk, measure, clean };
