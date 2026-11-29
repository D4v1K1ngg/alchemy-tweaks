// Auditorias somente leitura que alimentam o Diagnostico: energia (powercfg), memoria avancada, link PCIe/GPU e servicos/tarefas.
// Cada funcao devolve "achados" {id, area, sev, title, evidence, impact?, fix?}. Nada aqui altera o sistema.
const { execFile, spawn } = require('child_process');

const F = (id, area, sev, title, evidence, extra = {}) => ({ id, area, sev, title, evidence, ...extra });
const arr = x => (x == null ? [] : [].concat(x));
const gb = b => (b / 2 ** 30).toFixed(1);

function ps(script, timeout = 60000) {
  return new Promise(resolve => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; ${script}`], { windowsHide: true });
    let out = ''; const t = setTimeout(() => p.kill(), timeout);
    p.stdout.on('data', d => (out += d)); p.on('close', () => { clearTimeout(t); try { resolve(JSON.parse(out)); } catch { resolve(null); } });
  });
}
const exec = (cmd, args, timeout = 15000) => new Promise(res => execFile(cmd, args, { windowsHide: true, timeout, maxBuffer: 4e6, encoding: 'latin1' }, (e, out) => res({ ok: !e, out: String(out || '') })));

// =====================================================================================================
// 1) ENERGIA — configuracoes internas do plano ativo, quem impede a suspensao, ultimo despertar e timers
// =====================================================================================================
const SUB_PROC = '54533251-82be-4824-96c1-47b60b740d00', SUB_USB = '2a737441-1930-4402-8d77-b2bebba308a3', SUB_PCI = '501a4d13-42af-4429-9fd1-a8218c268e20';
const POWER_SETTINGS = [
  { id: 'procMax', sub: SUB_PROC, set: 'bc5038f7-23e0-4960-96da-33abaf5935ec' },    // estado maximo do processador (%)
  { id: 'procMin', sub: SUB_PROC, set: '893dee8e-2bef-41e0-89c6-b55d0929964c' },    // estado minimo (%)
  { id: 'boost', sub: SUB_PROC, set: 'be337238-0d82-4146-a960-4f3749d470c7' },      // modo de boost (0 = desativado)
  { id: 'parking', sub: SUB_PROC, set: '0cc5b647-c1df-4637-891a-dec35c318583' },    // nucleos minimos desestacionados (%)
  { id: 'usb', sub: SUB_USB, set: '48e6b7a6-50f5-4782-a5d4-53bb8f07e226' },         // suspensao seletiva de USB (1 = ativada)
  { id: 'aspm', sub: SUB_PCI, set: 'ee12f906-d277-404b-b6da-e5fa1a576df5' },        // gerenciamento de energia do PCIe (2 = max. economia)
];

// "...Índice de Configuração de Energia CA Atual: 0x00000064 ... CC Atual: 0x00000032" -> { ac:100, dc:50 }; vale em qualquer idioma
function parseIndexes(text) {
  const m = String(text).match(/0x[0-9a-fA-F]{8}/g);
  if (!m || m.length < 2) return null;
  return { ac: parseInt(m[m.length - 2], 16), dc: parseInt(m[m.length - 1], 16) };
}

// /requests: secoes "DISPLAY:", "SYSTEM:"... cada uma com "None."/"Nenhum." ou linhas "[DRIVER]/[PROCESS]/[SERVICE] caminho"
function parseRequests(text) {
  const out = [], lines = String(text).split(/\r?\n/);
  let section = null;
  for (const l of lines) {
    const h = l.match(/^([A-ZÇÃÁÉÍÓÚÂÊÔ ]+):\s*$/);
    if (h) { section = h[1].trim(); continue; }
    const e = l.match(/^\[(DRIVER|PROCESS|SERVICE)\]\s*(.+)$/i);
    if (e && section) out.push({ section, kind: e[1].toUpperCase(), who: e[2].trim().split(/[\\/]/).pop() });
  }
  return out;
}

async function powerData() {
  const plans = await ps(`$a = @(Get-CimInstance -Namespace root/cimv2/power -ClassName Win32_PowerPlan | ForEach-Object { [pscustomobject]@{ name=[string]$_.ElementName; guid=([string]$_.InstanceID -replace '.*\\{|\\}.*',''); active=[bool]$_.IsActive } }); ConvertTo-Json -InputObject $a -Compress`);
  const list = arr(plans), active = list.find(p => p.active);
  const scheme = active?.guid || 'SCHEME_CURRENT';
  const values = {};
  for (const s of POWER_SETTINGS) { const r = await exec('powercfg', ['/query', scheme, s.sub, s.set]); const v = r.ok ? parseIndexes(r.out) : null; if (v) values[s.id] = v; }
  const [req, wake, timers, states] = await Promise.all([exec('powercfg', ['/requests']), exec('powercfg', ['/lastwake']), exec('powercfg', ['/waketimers']), exec('powercfg', ['/availablesleepstates'])]);
  return { plans: list, active, values, requests: parseRequests(req.out), lastwake: wake.out.trim(), timers: timers.out.trim(), states: states.out.trim() };
}

function powerFindings(d, mach = {}) {
  const f = [], v = d.values || {};
  const name = d.active?.name || 'plano ativo';
  if (v.procMax && v.procMax.ac < 100) f.push(F('pwr.procmax', 'perf', 'warn', 'CPU limitada pelo plano de energia', `No plano "${name}" o estado máximo do processador na tomada é ${v.procMax.ac}%: a CPU nunca passa desse limite.`, { impact: 'Desempenho menor do que o hardware entrega, em jogos e em tudo.', fix: { type: 'manual', text: 'Painel de Controle › Opções de Energia › Alterar configurações avançadas › Gerenciamento de energia do processador › Estado máximo do processador = 100%.' } }));
  if (v.boost && v.boost.ac === 0) f.push(F('pwr.boost', 'perf', 'warn', 'Boost da CPU desativado no plano', `O modo de aumento de desempenho do processador está desativado (${name}).`, { impact: 'A CPU fica presa no clock base e perde o turbo.', fix: { type: 'manual', text: 'Opções avançadas de energia › Processador › Modo de aumento de desempenho: escolha "Ativado" ou "Agressivo".' } }));
  if (!mach.laptop && v.usb && v.usb.ac === 1) f.push(F('pwr.usb', 'perf', 'info', 'Suspensão seletiva de USB ativada', 'O Windows pode pôr portas USB para dormir; mouse e teclado às vezes demoram a responder ao voltar.', { fix: { type: 'tweak', id: '144' } }));
  if (!mach.laptop && v.aspm && v.aspm.ac === 2) f.push(F('pwr.aspm', 'perf', 'info', 'PCIe em economia máxima de energia', 'O link PCIe (placa de vídeo e SSD) usa o modo de máxima economia na tomada; costuma ser inofensivo, mas pode somar micro-atrasos.', { fix: { type: 'tweak', id: '145' } }));
  if (v.procMax && v.procMax.ac >= 100 && !(v.boost && v.boost.ac === 0) && !f.length) f.push(F('pwr.plan', 'perf', 'ok', 'Configurações internas do plano de energia', `"${name}": processador 100% máx., boost ${v.boost ? (v.boost.ac === 0 ? 'desativado' : 'ativo') : 'padrão'}, sem limites escondidos.`));
  const req = (d.requests || []).filter(r => !/chamador kernel|legacy kernel caller/i.test(r.who));
  if (req.length) f.push(F('pwr.requests', 'perf', 'info', 'Programas impedindo a suspensão/tela desligar', req.slice(0, 6).map(r => `${r.who} (${r.section.toLowerCase()})`).join('; ') + '.', { fix: { type: 'manual', text: 'Normal se estiver reproduzindo vídeo ou jogando. Se o PC nunca dorme, feche esses programas.' } }));
  const timers = /\[.+\]|\d{1,2}:\d{2}/.test(String(d.timers)) && !/n[ãa]o|none|no active|nenhum/i.test(String(d.timers).slice(0, 200));
  if (timers) f.push(F('pwr.timers', 'perf', 'info', 'Temporizadores de despertar ativos', String(d.timers).split(/\r?\n/).filter(Boolean).slice(0, 3).join(' · '), { fix: { type: 'manual', text: 'Se o PC acorda sozinho, desative "Permitir temporizadores de despertar" no plano de energia.' } }));
  return f;
}

// =====================================================================================================
// 2) MEMORIA AVANCADA — canais, pressao de commit, hard faults, pagefile e memoria comprimida
// =====================================================================================================
const S_MEM = `
$s = @(); 1..3 | ForEach-Object { $m = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory; $s += [double]$m.PageReadsPersec; Start-Sleep -Milliseconds 700 }
$m = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
$sticks = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object { [pscustomobject]@{ cap=[double]$_.Capacity; speed=[int]$_.ConfiguredClockSpeed; loc=[string]$_.DeviceLocator; bank=[string]$_.BankLabel } })
$pf = @(Get-CimInstance Win32_PageFileUsage | ForEach-Object { [pscustomobject]@{ size=[double]$_.AllocatedBaseSize; use=[double]$_.CurrentUsage; peak=[double]$_.PeakUsage } })
$comp = (Get-Process -Name 'Memory Compression').WorkingSet64
$os = Get-CimInstance Win32_OperatingSystem
[pscustomobject]@{ faults = ($s | Measure-Object -Average).Average; committed=[double]$m.CommittedBytes; limit=[double]$m.CommitLimit; avail=[double]$m.AvailableBytes; total=[double]$os.TotalVisibleMemorySize * 1024; comp=[double]$comp; sticks=$sticks; pf=$pf } | ConvertTo-Json -Compress -Depth 4`;

function memoryFindings(d, mach = {}) {
  const f = [];
  if (!d) return [F('mem.read', 'mem', 'info', 'Memória indisponível', 'Não foi possível ler os contadores de memória.')];
  const sticks = arr(d.sticks);
  if (sticks.length) {
    const sizes = [...new Set(sticks.map(s => s.cap))];
    if (sticks.length === 1 && !mach.laptop) f.push(F('mem.channels', 'mem', 'warn', 'Provável memória em canal único', `Só 1 módulo de ${gb(sticks[0].cap)} GB. Com um pente só, a banda de memória cai pela metade e jogos sentem (principalmente a 1% low).`, { impact: 'Perda real de desempenho em jogos e em integrados.', fix: { type: 'manual', text: 'Use 2 módulos iguais nos slots recomendados no manual da placa-mãe (geralmente A2 e B2).' } }));
    else if (sticks.length === 1) f.push(F('mem.channels', 'mem', 'info', 'Um único módulo de memória', `${gb(sticks[0].cap)} GB; em notebooks pode ser a configuração de fábrica (confira se há segundo slot livre).`));
    else f.push(F('mem.channels', 'mem', sizes.length > 1 ? 'info' : 'ok', 'Módulos de memória', `${sticks.length} módulos${sizes.length === 1 ? ` iguais de ${gb(sticks[0].cap)} GB` : ' de tamanhos diferentes (pode reduzir a banda em modo flex)'}, a ${Math.max(...sticks.map(s => s.speed))} MHz.`));
  }
  const pct = d.limit ? d.committed / d.limit * 100 : 0;
  f.push(pct >= 90 ? F('mem.commit', 'mem', 'critical', 'Memória comprometida perto do limite', `${gb(d.committed)} GB de ${gb(d.limit)} GB (${pct.toFixed(0)}%): programas podem falhar ao pedir mais memória.`, { fix: { type: 'nav', page: 'cleanup' } })
    : pct >= 75 ? F('mem.commit', 'mem', 'warn', 'Muita memória comprometida', `${gb(d.committed)} GB de ${gb(d.limit)} GB (${pct.toFixed(0)}%). Aumentar o pagefile ou fechar programas dá folga.`, { fix: { type: 'nav', page: 'cleanup' } })
    : F('mem.commit', 'mem', 'ok', 'Memória disponível', `${gb(d.avail)} GB de RAM disponíveis agora. Memória comprometida (reservada pelos programas, não é o uso de RAM): ${gb(d.committed)} GB de ${gb(d.limit)} GB (${pct.toFixed(0)}%).`));
  const faults = Math.round(d.faults || 0);
  // muitas leituras com memoria sobrando costumam ser arquivos sendo carregados, nao falta de RAM
  const low = d.avail < 4 * 2 ** 30;
  f.push(faults >= 300 && low ? F('mem.faults', 'mem', 'warn', 'Paginação intensa em disco (hard faults)', `${faults} leituras de paginação por segundo: o Windows está usando o disco como memória. Típico de pouca RAM livre.`, { impact: 'Travadas e carregamentos lentos.', fix: { type: 'manual', text: 'Feche programas pesados ou aumente a RAM.' } })
    : faults >= 300 ? F('mem.faults', 'mem', 'info', 'Muita leitura paginada do disco', `${faults} leituras por segundo no momento da medição, mas há ${gb(d.avail)} GB de memória disponíveis: costuma ser carregamento de arquivos, não falta de RAM.`)
    : faults >= 80 ? F('mem.faults', 'mem', 'info', 'Alguma paginação em disco', `${faults} leituras de paginação por segundo no momento da medição.`)
    : F('mem.faults', 'mem', 'ok', 'Paginação em disco', `${faults} leituras de paginação por segundo (baixo).`));
  const pf = arr(d.pf);
  if (!pf.length) f.push(F('mem.pagefile', 'mem', 'info', 'Sem arquivo de paginação', 'Alguns jogos fecham sozinhos quando a RAM acaba se não houver pagefile.', { fix: { type: 'tweak', id: '114' } }));
  else { const u = pf[0].size ? pf[0].use / pf[0].size * 100 : 0; f.push(u >= 70 ? F('mem.pagefile', 'mem', 'warn', 'Pagefile quase cheio', `${Math.round(pf[0].use)} MB de ${Math.round(pf[0].size)} MB em uso (pico ${Math.round(pf[0].peak)} MB).`, { fix: { type: 'tweak', id: '114' } }) : F('mem.pagefile', 'mem', 'ok', 'Arquivo de paginação', `${Math.round(pf[0].use)} MB de ${Math.round(pf[0].size)} MB em uso (pico ${Math.round(pf[0].peak)} MB).`)); }
  if (d.comp >= 2 * 2 ** 30) f.push(F('mem.compress', 'mem', 'info', 'Muita memória comprimida', `${gb(d.comp)} GB em memória comprimida: sinal de que a RAM esteve apertada.`));
  return f;
}
const memoryAudit = async mach => memoryFindings(await ps(S_MEM, 40000), mach);

// =====================================================================================================
// 3) PCIe / GPU NVIDIA — geracao e largura do link, Resizable BAR e limite de potencia
// =====================================================================================================
const SMI = ['name', 'driver_version', 'pcie.link.gen.current', 'pcie.link.gen.max', 'pcie.link.width.current', 'pcie.link.width.max', 'utilization.gpu', 'memory.total', 'power.limit', 'power.max_limit'];
const smi = args => new Promise(res => {
  const bins = ['nvidia-smi', 'C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe']; let i = 0;
  const next = () => (i >= bins.length ? res(null) : execFile(bins[i++], args, { windowsHide: true, timeout: 10000, encoding: 'latin1' }, (e, out) => (e ? next() : res(String(out)))));
  next();
});
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

function parseGpuLink(csv, bar) {
  const x = String(csv || '').split(/\r?\n/)[0].split(/\s*,\s*/);
  if (x.length < SMI.length) return null;
  const r = { name: x[0], driver: x[1], genCur: num(x[2]), genMax: num(x[3]), wCur: num(x[4]), wMax: num(x[5]), util: num(x[6]), vram: num(x[7]), pl: num(x[8]), plMax: num(x[9]) };
  const m = String(bar || '').match(/BAR1 Memory Usage[\s\S]*?Total\s*:\s*(\d+)\s*MiB/i);
  r.bar1 = m ? +m[1] : null;
  return r;
}

function gpuLinkFindings(r) {
  const f = [];
  if (!r) return f;
  const reduced = (r.genCur != null && r.genMax != null && r.genCur < r.genMax) || (r.wCur != null && r.wMax != null && r.wCur < r.wMax);
  const cur = `PCIe Gen${r.genCur} x${r.wCur} (máximo da placa: Gen${r.genMax} x${r.wMax})`;
  if (!reduced) f.push(F('hw.pcie', 'hw', 'ok', 'Link PCIe da GPU', `${r.name}: ${cur}, no máximo.`));
  else if (r.util != null && r.util >= 60) f.push(F('hw.pcie', 'hw', 'warn', 'Link PCIe da GPU abaixo do máximo sob carga', `${cur} com ${r.util}% de uso.`, { impact: 'Slot, riser ou BIOS limitando a banda da placa de vídeo.', fix: { type: 'manual', text: 'Reencaixe a placa, confira o slot (use o x16 principal) e a configuração de PCIe na BIOS.' } }));
  else f.push(F('hw.pcie', 'hw', 'info', 'Link PCIe da GPU reduzido em repouso', `${cur}. Em repouso o link cai para economizar energia: é normal. Para validar, rode com um jogo aberto (a medição só vale sob carga).`));
  if (r.bar1 != null && r.vram) {
    if (r.bar1 >= r.vram * 0.9) f.push(F('hw.rebar', 'hw', 'ok', 'Resizable BAR', `Ativo (BAR1 de ${r.bar1} MiB para ${r.vram} MiB de VRAM).`));
    else if (r.bar1 <= 512) f.push(F('hw.rebar', 'hw', 'info', 'Resizable BAR parece desativado', `BAR1 de ${r.bar1} MiB para ${r.vram} MiB de VRAM. Na BIOS ative "Above 4G Decoding" e "Resizable BAR"; o ganho varia por jogo (de nenhum a alguns %).`, { fix: { type: 'manual', text: 'BIOS/UEFI › Advanced › PCI › Above 4G Decoding = Enabled e Re-Size BAR Support = Enabled; use o driver de vídeo atual.' } }));
  }
  if (r.pl && r.plMax && r.pl < r.plMax * 0.9) f.push(F('hw.powerlimit', 'hw', 'info', 'Limite de potência da GPU abaixo do máximo', `${r.pl} W de ${r.plMax} W possíveis. Comum em ajuste de eficiência; só é problema se você não configurou isso.`));
  return f;
}
async function gpuLinkAudit() {
  const csv = await smi([`--query-gpu=${SMI.join(',')}`, '--format=csv,noheader,nounits']);
  if (!csv) return [];
  return gpuLinkFindings(parseGpuLink(csv, await smi(['-q', '-d', 'MEMORY'])));
}

// =====================================================================================================
// 4) SERVICOS E TAREFAS AGENDADAS — falhas repetidas e itens de terceiros que sobem com o Windows
// =====================================================================================================
const S_SERVICES = `
$svc = @(Get-CimInstance Win32_Service | Where-Object { $_.StartMode -eq 'Auto' -and $_.PathName -notmatch '(?i)windows|microsoft' } | ForEach-Object { $p = if ($_.ProcessId) { (Get-Process -Id $_.ProcessId).WorkingSet64 } else { 0 }; [pscustomobject]@{ name=[string]$_.DisplayName; state=[string]$_.State; mem=[double]$p } })
$fail = @(Get-WinEvent -FilterHashtable @{ LogName='System'; ProviderName='Service Control Manager'; Id=7031,7034; StartTime=(Get-Date).AddDays(-30) } -MaxEvents 400 | ForEach-Object { [string]$_.Properties[0].Value })
$tasks = @(Get-ScheduledTask | Where-Object { $_.State -ne 'Disabled' -and -not $_.TaskPath.StartsWith('\\Microsoft\\') -and ($_.Triggers | Where-Object { $_.CimClass.CimClassName -match 'Logon|Boot' }) } | ForEach-Object { [string]$_.TaskName })
[pscustomobject]@{ svc=$svc; fail=$fail; tasks=$tasks } | ConvertTo-Json -Compress -Depth 4`;

function servicesFindings(d) {
  const f = [];
  if (!d) return f;
  const counts = {}; arr(d.fail).forEach(n => (counts[n] = (counts[n] || 0) + 1));
  const bad = Object.entries(counts).filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]);
  f.push(bad.length ? F('svc.failures', 'win', 'warn', 'Serviços que travam repetidamente', bad.slice(0, 5).map(([n, c]) => `${n} (${c}×)`).join('; ') + ' nos últimos 30 dias.', { fix: { type: 'manual', text: 'Atualize ou reinstale o programa dono do serviço; veja o Visualizador de Eventos › Sistema (Service Control Manager).' } })
    : F('svc.failures', 'win', 'ok', 'Falhas de serviços', 'Nenhum serviço travou repetidamente nos últimos 30 dias.'));
  const svc = arr(d.svc).sort((a, b) => b.mem - a.mem);
  if (svc.length) f.push(F('svc.third', 'win', 'info', `${svc.length} serviço(s) de terceiros iniciam com o Windows`, svc.slice(0, 5).map(s => `${s.name}${s.mem ? ` (${Math.round(s.mem / 2 ** 20)} MB)` : ''}`).join('; ') + (svc.length > 5 ? '…' : '') + '.', { fix: { type: 'manual', text: 'Abra services.msc e só desative o que você reconhece e não usa; evite mexer em serviços de driver, antivírus e anti-cheat.' } }));
  const tasks = arr(d.tasks);
  if (tasks.length) f.push(F('svc.tasks', 'win', 'info', `${tasks.length} tarefa(s) agendada(s) de terceiros ao entrar/ligar`, tasks.slice(0, 6).join('; ') + (tasks.length > 6 ? '…' : '') + '.', { fix: { type: 'manual', text: 'Agendador de Tarefas › Biblioteca: desative só as que você reconhece (atualizadores, telemetria de apps).' } }));
  return f;
}
const servicesAudit = async () => servicesFindings(await ps(S_SERVICES, 90000));

const powerAudit = async mach => powerFindings(await powerData(), mach);

module.exports = { powerAudit, memoryAudit, gpuLinkAudit, servicesAudit, powerData, parseIndexes, parseRequests, powerFindings, memoryFindings, parseGpuLink, gpuLinkFindings, servicesFindings };
