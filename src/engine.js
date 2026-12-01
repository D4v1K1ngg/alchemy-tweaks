// Motor: monta um script PowerShell com o prelude (helpers de snapshot/rollback) + os blocos
// Apply/Remove dos tweaks selecionados, executa num unico processo e transmite o progresso.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');
const { tweaks, profiles } = require('./patches').apply(JSON.parse(fs.readFileSync(path.join(DATA, 'tweaks.json'), 'utf8').replace(/^\uFEFF/, '')));
const readPs = f => fs.readFileSync(path.join(DATA, f), 'utf8').replace(/^\uFEFF/, '');
const prelude = `${readPs('prelude.ps1')}\n${readPs('capture.ps1')}`;
const byId = new Map(tweaks.map(t => [t.id, t]));

const BOM = '\uFEFF';
const NL = '\n';
const psq = s => `'${String(s).replace(/'/g, "''")}'`;

const runner = `
function Invoke-One {
    param([string]$Id, [string]$Action, [scriptblock]$Block)
    Write-Output ("@@BEG|$Id|$Action")
    $global:CaptureId = $null
    try {
        $out = & $Block 2>&1
        foreach ($l in @($out)) { if ($l) { Write-Output ("@@OUT|" + [string]$l) } }
        Write-Output ("@@RES|$Id|$Action|1|")
    } catch {
        Write-Output ("@@RES|$Id|$Action|0|" + ([string]$_.Exception.Message -replace '[\\r\\n]+', ' '))
    }
}
`;

const call = (id, action, body) => `Invoke-One -Id ${psq(id)} -Action ${psq(action)} -Block {${NL}${body}${NL}}`;
const assemble = calls => BOM + [prelude, runner, ...calls].join(NL);

// applied = o que ja consta como aplicado: so um ajuste ainda nao aplicado tem o valor atual guardado como original
function buildScript(ids, action, applied = {}) {
  const key = action === 'apply' ? 'apply' : 'remove';
  return assemble(ids.map(id => call(id, key, key === 'apply'
    ? `Start-Capture ${psq(id)} $${applied[id] ? 'false' : 'true'}${NL}Add-ExtraCapture ${psq(id)}${NL}${byId.get(id).apply}`
    : `Invoke-Revert ${psq(id)} {${NL}${byId.get(id).remove}${NL}}`)));
}

// Executa um script PowerShell ja montado, interpretando as linhas @@RES/@@LOG/@@OUT.
function execute(scriptText, onEvent) {
  const file = path.join(os.tmpdir(), `alchemy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.ps1`);
  fs.writeFileSync(file, scriptText, 'utf8');
  return new Promise(resolve => {
    const results = [];
    const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
    let buf = '';
    const line = raw => {
      const l = raw.replace(/\r$/, '');
      if (l.startsWith('@@BEG|')) {
        const [, id, act] = l.split('|');
        onEvent({ type: 'begin', id, action: act });
      } else if (l.startsWith('@@RES|')) {
        const [, id, act, ok, ...msg] = l.split('|');
        const r = { id, action: act, ok: ok === '1', error: msg.join('|') };
        results.push(r);
        onEvent({ type: 'result', ...r });
      } else if (l.startsWith('@@LOG|')) {
        const [, level, ...msg] = l.split('|');
        onEvent({ type: 'log', level, msg: msg.join('|') });
      } else if (l.startsWith('@@OUT|')) {
        onEvent({ type: 'out', msg: l.slice(6) });
      } else if (l.trim()) {
        onEvent({ type: 'out', msg: l });
      }
    };
    const feed = d => { buf += d.toString('utf8'); const parts = buf.split(NL); buf = parts.pop(); parts.forEach(line); };
    ps.stdout.on('data', feed);
    ps.stderr.on('data', d => onEvent({ type: 'out', msg: d.toString('utf8').trim() }));
    ps.on('close', () => { if (buf) line(buf); fs.unlink(file, () => {}); resolve(results); });
  });
}

// Roda uma lista de ids de tweaks; onEvent recebe {type:'log'|'out'|'result', ...}. Resolve com os resultados.
function run(ids, action, onEvent, applied) {
  return execute(buildScript(ids.filter(id => byId.has(id)), action, applied), onEvent);
}

// Blocos avulsos (fora da tabela de tweaks): items = [{ id, action, script }]
const runBlocks = (items, onEvent) => execute(assemble(items.map(i => call(i.id, i.action, i.script))), onEvent);
const buildBlocks = items => assemble(items.map(i => call(i.id, i.action, i.script)));

function psOneShot(command) {
  return new Promise(resolve => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
      `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${command}`], { windowsHide: true });
    let out = '';
    ps.stdout.on('data', d => (out += d));
    ps.stderr.on('data', d => (out += d));
    ps.on('close', code => resolve({ ok: code === 0, out: out.trim() }));
  });
}

const createRestorePoint = () => psOneShot(
  `Enable-ComputerRestore -Drive 'C:\\' -EA SilentlyContinue; Checkpoint-Computer -Description 'Alchemy Tweaks - Pre-Otimizacao' -RestorePointType MODIFY_SETTINGS -EA Stop`);

module.exports = { tweaks, profiles, byId, run, runBlocks, buildBlocks, buildScript, createRestorePoint, psq };
