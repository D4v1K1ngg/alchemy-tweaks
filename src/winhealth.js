// Saude do Windows: verificacoes (somente leitura) de imagem do Windows (DISM), arquivos protegidos (SFC) e disco (CHKDSK online),
// SEPARADAS dos reparos (RestoreHealth e sfc /scannow, inclusive com ISO como fonte), que so rodam com confirmacao e geram registro.
// Exige administrador. DISM, SFC e CHKDSK sao executados diretamente para ler a porcentagem real de progresso.
const { spawn } = require('child_process');
const fs = require('fs');

let current = null;
const stopCurrent = () => { if (current) { current.cancelled = true; try { current.child?.kill(); } catch {} } };

// ---------- decodificacao: sfc escreve UTF-16; dism/chkdsk escrevem na pagina OEM (850 em pt-BR); PowerShell vamos forcar UTF-8 ----------
const CP850 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';
const decodeOem = b => { let s = ''; for (const c of b) s += c < 128 ? String.fromCharCode(c) : CP850[c - 128]; return s; };
const decode = (buf, utf8) => { const b = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), 'latin1'); return b.includes(0) ? b.toString('utf16le').replace(/\u0000/g, '') : utf8 ? b.toString('utf8') : decodeOem(b); };

// porcentagem na saida: "[=====  45.0%  =====]" (DISM), "Verificação 23% concluída." (SFC), "Concluído: 40%" (CHKDSK)
function lastPct(text) { const m = [...String(text).matchAll(/(\d{1,3}(?:[.,]\d)?)\s*%/g)]; if (!m.length) return null; const v = parseFloat(m[m.length - 1][1].replace(',', '.')); return v >= 0 && v <= 100 ? v : null; }

function runProc(cmd, args, { onPct, timeoutMs = 3600000, utf8 = false } = {}) {
  return new Promise(resolve => {
    const child = spawn(cmd, args, { windowsHide: true });
    if (current) current.child = child;
    const chunks = []; let odd = null;
    const t = setTimeout(() => { child.kill(); }, timeoutMs);
    const feed = d => {
      chunks.push(d);
      if (!onPct) return;
      let b = odd ? Buffer.concat([odd, d]) : d; odd = null;
      if (b.includes(0) && b.length % 2) { odd = b.subarray(b.length - 1); b = b.subarray(0, b.length - 1); }   // UTF-16: nao parte um caractere ao meio
      const p = lastPct(decode(b, utf8)); if (p != null) onPct(p);
    };
    child.stdout.on('data', feed); child.stderr.on('data', feed);
    child.on('error', e => { clearTimeout(t); resolve({ code: -1, out: String(e.message) }); });
    child.on('close', (code, signal) => { clearTimeout(t); resolve({ code, signal, out: decode(Buffer.concat(chunks), utf8) }); });
  });
}
const psUtf8 = script => ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${script}`];

// ---------- interpretacao (funcoes puras, testadas com amostras em portugues e ingles) ----------
function interpretSfc(text) {
  const t = String(text).toLowerCase();
  if (/n[ãa]o encontrou (nenhuma )?viola|did not find any integrity violations|found no integrity violations/.test(t)) return { status: 'ok', text: 'Nenhuma violação de integridade nos arquivos protegidos do Windows.' };
  if (/encontrou viola[çc][õo]es de integridade|found integrity violations|corrupt files/.test(t)) return { status: 'warn', text: 'O SFC encontrou arquivos protegidos corrompidos. Use o reparo (DISM, depois SFC) nesta página.' };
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
  if (/nonrepairable/i.test(s)) return { status: 'critical', text: 'A imagem do Windows está corrompida e não é reparável pelo DISM; talvez seja preciso um reparo no local (reinstalar o Windows mantendo arquivos).' };
  if (/repairable/i.test(s)) return { status: 'warn', text: 'A imagem do Windows tem corrupção reparável. Use o reparo (DISM, depois SFC) na aba Saúde do Windows.' };
  return { status: 'unknown', text: 'Não foi possível ler o estado da imagem do Windows (execute como administrador).' };
}
// codigo HRESULT do DISM -> explicacao em portugues (o texto original do DISM e longo e tecnico)
const DISM_ERRORS = {
  '800f0915': 'O Windows Update não tinha os arquivos de reparo (0x800f0915). Use uma ISO oficial do Windows da mesma versão como fonte do reparo.',
  '800f081f': 'Os arquivos de origem do reparo não foram encontrados (0x800f081f). Use uma ISO oficial do Windows da mesma versão como fonte do reparo.',
  '800f0906': 'Não foi possível baixar os arquivos de reparo (0x800f0906): verifique a internet/proxy ou use uma ISO do Windows como fonte.',
  '800f0907': 'Uma política de grupo bloqueia o download dos arquivos de reparo (0x800f0907). Use uma ISO do Windows como fonte.',
  '800f0922': 'O reparo falhou ao preparar o repositório (0x800f0922): reinicie e tente de novo; verifique espaço livre e a partição reservada do sistema.',
  '80070005': 'Acesso negado (0x80070005): execute o Alchemy Tweaks como administrador.',
  '80070002': 'Arquivo de origem não encontrado (0x80070002): confira o caminho da ISO.',
  '800736b3': 'Arquivo de origem não confiável ou de versão diferente (0x800736b3): use uma ISO da mesma versão do seu Windows.',
};
function explainDismError(out) {
  const code = (String(out).match(/0x([0-9a-f]{8})/i) || [])[1]?.toLowerCase();
  return { code: code ? '0x' + code : null, text: (code && DISM_ERRORS[code]) || (code ? `O DISM falhou com o erro 0x${code}. Consulte C:\\Windows\\Logs\\DISM\\dism.log.` : 'O DISM terminou sem sucesso. Consulte C:\\Windows\\Logs\\DISM\\dism.log.') };
}

// ---------- verificacoes ----------
const checks = {
  async dismState() {
    const r = await runProc('powershell.exe', psUtf8("$ErrorActionPreference='Stop'; try { (Repair-WindowsImage -Online -CheckHealth).ImageHealthState } catch { 'ERRO ' + $_.Exception.Message }"), { utf8: true, timeoutMs: 4 * 60000 });
    const out = r.out.trim().split(/\r?\n/).pop();
    return /^ERRO/.test(out) ? { status: 'unknown', text: out.slice(5) || 'Falha ao consultar o DISM (execute como administrador).' } : interpretDism(out);
  },
  // ScanHealth varre o repositorio de componentes (varios minutos) e atualiza o estado que o CheckHealth le
  async dism(deep, onPct) {
    if (deep) {
      const r = await runProc('dism.exe', ['/Online', '/Cleanup-Image', '/ScanHealth', '/NoRestart'], { onPct, timeoutMs: 45 * 60000 });
      if (r.code !== 0 && !current?.cancelled) return { id: 'dism', name: 'Imagem do Windows (DISM)', status: 'unknown', ...{ text: explainDismError(r.out).text } };
    }
    return { id: 'dism', name: 'Imagem do Windows (DISM)', ...(await checks.dismState()) };
  },
  async sfc(onPct) { const r = await runProc('sfc.exe', ['/verifyonly'], { onPct, timeoutMs: 45 * 60000 }); return { id: 'sfc', name: 'Arquivos protegidos (SFC)', ...interpretSfc(r.out) }; },
  async chkdsk(drive, onPct) { const r = await runProc('chkdsk.exe', [drive, '/scan'], { onPct, timeoutMs: 45 * 60000 }); return { id: 'chkdsk', name: `Sistema de arquivos (CHKDSK ${drive})`, ...interpretChkdsk(r.code, r.out), code: r.code }; },
};

// quick = so o DISM CheckHealth (segundos); full = DISM ScanHealth + SFC + CHKDSK (varios minutos), com progresso geral 0-100
async function verify(mode, emit) {
  if (current) throw new Error('Já existe uma verificação em andamento.');
  const ctl = current = { cancelled: false, child: null };
  const drive = process.env.SystemDrive || 'C:';
  const full = mode === 'full';
  const plan = full ? [['dism', 'DISM (repositório de componentes)', p => checks.dism(true, p)], ['sfc', 'SFC (arquivos protegidos)', p => checks.sfc(p)], ['chkdsk', `CHKDSK (${drive})`, p => checks.chkdsk(drive, p)]] : [['dism', 'DISM (CheckHealth)', () => checks.dism(false)]];
  const results = [];
  try {
    for (let i = 0; i < plan.length; i++) {
      const [id, label, fn] = plan[i];
      if (ctl.cancelled) break;
      emit({ type: 'start', id, label, index: i, total: plan.length, pct: Math.round(i / plan.length * 100) }); const t0 = Date.now();
      const r = { ...(await fn(p => emit({ type: 'progress', id, label, pct: Math.round((i + p / 100) / plan.length * 1000) / 10, stagePct: p }))), seconds: Math.round((Date.now() - t0) / 1000) };
      if (ctl.cancelled) break;
      results.push(r); emit({ type: 'done', ...r });
    }
    return { results, cancelled: ctl.cancelled };
  } finally { current = null; }
}

// ---------- reparos (nunca automaticos) ----------
const ISO_PS = (iso) => `$ErrorActionPreference = 'Stop'
$iso = '${String(iso).replace(/'/g, "''")}'
$bs = [char]92
$mounted = $false
try {
  $src = $iso
  if ($iso -match '(?i)\\.iso$') {
    $img = Mount-DiskImage -ImagePath $iso -PassThru; $mounted = $true
    $letter = ($img | Get-Volume).DriveLetter
    if (-not $letter) { throw 'Nao foi possivel montar a ISO.' }
    $root = $letter + ':' + $bs
    $src = $root + 'sources' + $bs + 'install.wim'
    if (-not (Test-Path -LiteralPath $src)) { $src = $root + 'sources' + $bs + 'install.esd' }
  }
  if (-not (Test-Path -LiteralPath $src)) { throw 'install.wim/install.esd nao encontrado na ISO.' }
  $edition = (Get-WindowsEdition -Online).Edition
  $idx = $null
  foreach ($i in @(Get-WindowsImage -ImagePath $src)) { $d = Get-WindowsImage -ImagePath $src -Index $i.ImageIndex; if ($d.EditionId -eq $edition) { $idx = $i.ImageIndex; break } }
  if (-not $idx) { $idx = 1 }
  $kind = if ($src -match '(?i)\\.esd$') { 'ESD' } else { 'WIM' }
  Write-Output ('FONTE ' + $kind + ' indice ' + $idx + ' edicao ' + $edition)
  & dism.exe /Online /Cleanup-Image /RestoreHealth ('/Source:' + $kind + ':' + $src + ':' + $idx) /LimitAccess
  Write-Output ('SAIDA ' + $LASTEXITCODE)
} catch { Write-Output ('ERRO ' + $_.Exception.Message) }
finally { if ($mounted) { try { Dismount-DiskImage -ImagePath $iso | Out-Null } catch {} } }`;

async function repair(which, emit, opts = {}) {
  if (current) throw new Error('Já existe uma operação em andamento.');
  const ctl = current = { cancelled: false, child: null };
  const onPct = p => emit({ type: 'progress', id: which, pct: p });
  try {
    emit({ type: 'start', id: which, label: which === 'files' ? 'sfc /scannow' : 'DISM /RestoreHealth', index: 0, total: 1, pct: 0 });
    const t0 = Date.now(); let res;
    if (which === 'files') {
      const r = await runProc('sfc.exe', ['/scannow'], { onPct, timeoutMs: 90 * 60000 });
      const ok = /n[ãa]o encontrou|did not find|reparou|successfully repaired|com [eê]xito/i.test(r.out) && !/n[ãa]o foi poss[ií]vel reparar|unable to fix/i.test(r.out);
      res = { ok: !ctl.cancelled && ok, text: ok ? 'SFC concluído sem pendências.' : 'O SFC terminou com pendências; reinicie, rode o reparo de imagem (DISM) e tente de novo.' };
    } else if (which === 'iso') {
      const iso = String(opts.iso || '');
      if (!/\.(iso|wim|esd)$/i.test(iso) || !fs.existsSync(iso)) throw new Error('Selecione um arquivo .iso, .wim ou .esd existente.');
      const r = await runProc('powershell.exe', psUtf8(ISO_PS(iso)), { utf8: true, onPct, timeoutMs: 90 * 60000 });
      const exit = (r.out.match(/SAIDA\s+(-?\d+)/) || [])[1], err = (r.out.match(/^ERRO (.+)$/m) || [])[1], src = (r.out.match(/^FONTE (.+)$/m) || [])[1];
      const ok = exit === '0' && !err;
      res = { ok: !ctl.cancelled && ok, text: ok ? `DISM concluído usando ${src || 'a ISO'}.` : err ? err : explainDismError(r.out).text };
    } else {
      const r = await runProc('dism.exe', ['/Online', '/Cleanup-Image', '/RestoreHealth', '/NoRestart'], { onPct, timeoutMs: 90 * 60000 });
      res = { ok: !ctl.cancelled && r.code === 0, text: r.code === 0 ? 'DISM concluído com sucesso.' : explainDismError(r.out).text, needIso: r.code !== 0 && /0x800f0915|0x800f081f|0x800f0906|0x800f0907/i.test(r.out) };
    }
    const done = { id: which, cancelled: ctl.cancelled, seconds: Math.round((Date.now() - t0) / 1000), ...res };
    emit({ type: 'done', ...done }); return done;
  } finally { current = null; }
}

const quickImage = () => checks.dism(false);   // CheckHealth: segundos, somente leitura (usado pelo Diagnostico)

module.exports = { quickImage, verify, repair, stopCurrent, interpretSfc, interpretChkdsk, interpretDism, explainDismError, lastPct, decode, decodeOem };
