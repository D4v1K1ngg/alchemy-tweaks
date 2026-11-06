// Saude do Windows: verificacoes (somente leitura) de imagem do Windows (DISM), arquivos protegidos (SFC) e disco (CHKDSK online),
// SEPARADAS dos reparos (RestoreHealth e sfc /scannow), que so rodam com confirmacao e geram registro. Exige administrador.
const { spawn } = require('child_process');

let current = null;
const stopCurrent = () => { if (current) { current.cancelled = true; try { current.child?.kill(); } catch {} } };

// sfc e chkdsk escrevem em UTF-16 quando a saida e redirecionada; sem isso o regex nunca casa
const decode = buf => { const b = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), 'latin1'); return (b.includes(0) ? b.toString('utf16le') : b.toString('latin1')).replace(/\u0000/g, ''); };

function runProc(cmd, args, onChunk, timeoutMs) {
  return new Promise(resolve => {
    const child = spawn(cmd, args, { windowsHide: true });
    if (current) current.child = child;
    const chunks = []; const t = setTimeout(() => child.kill(), timeoutMs);
    const feed = d => { chunks.push(d); onChunk?.(decode(d)); };
    child.stdout.on('data', feed); child.stderr.on('data', feed);
    child.on('error', e => { clearTimeout(t); resolve({ code: -1, out: String(e.message) }); });
    child.on('close', code => { clearTimeout(t); resolve({ code, out: decode(Buffer.concat(chunks)) }); });
  });
}

// ---------- interpretacao (funcoes puras, testadas com amostras em portugues e ingles) ----------
function interpretSfc(text) {
  const t = String(text).toLowerCase();
  if (/n[ãa]o encontrou (nenhuma )?viola|did not find any integrity violations|found no integrity violations/.test(t)) return { status: 'ok', text: 'Nenhuma violação de integridade nos arquivos protegidos do Windows.' };
  if (/encontrou viola[çc][õo]es de integridade|found integrity violations|corrupt files/.test(t)) return { status: 'warn', text: 'O SFC encontrou arquivos protegidos corrompidos. Use o reparo na aba Saúde do Windows (primeiro DISM, depois SFC).' };
  if (/n[ãa]o p[ôo]de|could not perform|pending|reiniciar|restart/.test(t)) return { status: 'unknown', text: 'O SFC não pôde verificar agora (há reinício pendente ou outra manutenção em andamento). Reinicie e tente de novo.' };
  return { status: 'unknown', text: 'Não consegui interpretar a saída do SFC.' };
}
// chkdsk /scan: 0 = sem erros; 1 = erros encontrados (e corrigidos online); 2+ = limpeza/impossivel verificar
function interpretChkdsk(code, text) {
  if (code === 0) return { status: 'ok', text: 'O sistema de arquivos não tem erros.' };
  if (code === 1) return { status: 'warn', text: 'O CHKDSK encontrou erros no sistema de arquivos e corrigiu o que foi possível online. Pode pedir uma verificação offline no próximo boot (chkdsk /f).' };
  const locked = /bloquead|locked|n[ãa]o p[ôo]de|cannot|in use/i.test(text);
  return { status: locked ? 'unknown' : 'warn', text: locked ? 'O CHKDSK não conseguiu verificar online (volume em uso). Agende a verificação para o próximo boot.' : `O CHKDSK terminou com código ${code}; revise o disco e faça backup.` };
}
function interpretDism(state) {
  const s = String(state).trim();
  if (/^healthy$/i.test(s)) return { status: 'ok', text: 'A imagem do Windows está íntegra (Healthy).' };
  if (/repairable/i.test(s) && !/non/i.test(s)) return { status: 'warn', text: 'A imagem do Windows tem corrupção reparável. Use o reparo na aba Saúde do Windows (primeiro DISM, depois SFC).' };
  if (/nonrepairable/i.test(s)) return { status: 'critical', text: 'A imagem do Windows está corrompida e não é reparável pelo DISM; talvez seja preciso reinstalar o Windows (reparo no local).' };
  return { status: 'unknown', text: 'Não foi possível ler o estado da imagem do Windows (execute como administrador).' };
}

// ---------- verificacoes ----------
const checks = {
  async dism(deep) {
    const r = await runProc('powershell.exe', ['-NoProfile', '-Command', `$ErrorActionPreference='Stop'; try { (Repair-WindowsImage -Online ${deep ? '-ScanHealth' : '-CheckHealth'}).ImageHealthState } catch { 'ERRO ' + $_.Exception.Message }`], null, deep ? 20 * 60000 : 4 * 60000);
    const out = r.out.trim().split(/\r?\n/).pop();
    return { id: 'dism', name: 'Imagem do Windows (DISM)', ...(/^ERRO/.test(out) ? { status: 'unknown', text: out.slice(5) || 'Falha ao consultar o DISM (execute como administrador).' } : interpretDism(out)) };
  },
  async sfc() { const r = await runProc('sfc.exe', ['/verifyonly'], null, 30 * 60000); return { id: 'sfc', name: 'Arquivos protegidos (SFC)', ...interpretSfc(r.out) }; },
  async chkdsk(drive = 'C:') { const r = await runProc('chkdsk.exe', [drive, '/scan'], null, 30 * 60000); return { id: 'chkdsk', name: `Sistema de arquivos (CHKDSK ${drive})`, ...interpretChkdsk(r.code, r.out), code: r.code }; },
};

// quick = so o DISM CheckHealth (segundos); full = DISM ScanHealth + SFC + CHKDSK (varios minutos)
async function verify(mode, emit) {
  if (current) throw new Error('Já existe uma verificação em andamento.');
  const ctl = current = { cancelled: false, child: null };
  const plan = mode === 'full' ? [['dism', () => checks.dism(true)], ['sfc', checks.sfc], ['chkdsk', () => checks.chkdsk(process.env.SystemDrive || 'C:')]] : [['dism', () => checks.dism(false)]];
  const results = [];
  try {
    for (const [id, fn] of plan) {
      if (ctl.cancelled) break;
      emit({ type: 'start', id }); const t0 = Date.now();
      const r = { ...(await fn()), seconds: Math.round((Date.now() - t0) / 1000) };
      if (ctl.cancelled) break;
      results.push(r); emit({ type: 'done', ...r });
    }
    return { results, cancelled: ctl.cancelled };
  } finally { current = null; }
}

// ---------- reparos (nunca automaticos) ----------
async function repair(which, emit) {
  if (current) throw new Error('Já existe uma operação em andamento.');
  const ctl = current = { cancelled: false, child: null };
  try {
    emit({ type: 'start', id: which });
    const t0 = Date.now();
    const r = which === 'image'
      ? await runProc('powershell.exe', ['-NoProfile', '-Command', `$ErrorActionPreference='Stop'; try { $x = Repair-WindowsImage -Online -RestoreHealth; 'OK ' + $x.ImageHealthState } catch { 'ERRO ' + $_.Exception.Message }`], null, 60 * 60000)
      : await runProc('sfc.exe', ['/scannow'], null, 60 * 60000);
    const last = r.out.trim().split(/\r?\n/).pop();
    const ok = which === 'image' ? /^OK/.test(last) : /n[ãa]o encontrou|did not find|reparou|successfully repaired|com [eê]xito/i.test(r.out);
    const res = { id: which, ok: !ctl.cancelled && ok, cancelled: ctl.cancelled, seconds: Math.round((Date.now() - t0) / 1000), text: which === 'image' ? (ok ? 'DISM concluído: ' + last.slice(3) : last.replace(/^ERRO /, '')) : (ok ? 'SFC concluído sem pendências.' : 'O SFC terminou com pendências; reinicie e verifique de novo.') };
    emit({ type: 'done', ...res }); return res;
  } finally { current = null; }
}

const quickImage = () => checks.dism(false);   // CheckHealth: segundos, somente leitura (usado pelo Diagnostico)

module.exports = { quickImage, verify, repair, stopCurrent, interpretSfc, interpretChkdsk, interpretDism, decode };
