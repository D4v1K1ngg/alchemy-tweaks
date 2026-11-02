// Motor: monta um script PowerShell com o prelude (helpers de snapshot/rollback) + os blocos
// Apply/Remove dos tweaks selecionados, executa num unico processo e transmite o progresso.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');
const { tweaks, profiles } = JSON.parse(fs.readFileSync(path.join(DATA, 'tweaks.json'), 'utf8').replace(/^\uFEFF/, ''));
const prelude = fs.readFileSync(path.join(DATA, 'prelude.ps1'), 'utf8').replace(/^\uFEFF/, '');
const byId = new Map(tweaks.map(t => [t.id, t]));

const BOM = '\uFEFF';
const psq = s => `'${String(s).replace(/'/g, "''")}'`;

const runner = `
function Invoke-One {
    param([string]$Id, [string]$Action, [scriptblock]$Block)
    try {
        $out = & $Block 2>&1
        foreach ($l in @($out)) { if ($l) { Write-Output ("@@OUT|" + [string]$l) } }
        Write-Output ("@@RES|$Id|$Action|1|")
    } catch {
        Write-Output ("@@RES|$Id|$Action|0|" + ([string]$_.Exception.Message -replace '[\\r\\n]+', ' '))
    }
}
`;

function buildScript(ids, action) {
  const key = action === 'apply' ? 'apply' : 'remove';
  const calls = ids.map(id => `Invoke-One -Id ${psq(id)} -Action ${psq(key)} -Block {\n${byId.get(id)[key]}\n}`);
  return BOM + [prelude, runner, ...calls].join('\n');
}

// Roda uma lista de ids; onEvent recebe {type:'log'|'out'|'result', ...}. Resolve com os resultados.
function run(ids, action, onEvent) {
  ids = ids.filter(id => byId.has(id));
  const file = path.join(os.tmpdir(), `alchemy-${Date.now()}.ps1`);
  fs.writeFileSync(file, buildScript(ids, action), 'utf8');
  return new Promise(resolve => {
    const results = [];
    const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
    let buf = '';
    const line = l => {
      l = l.replace(/\r$/, '');
      if (l.startsWith('@@RES|')) {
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
    const feed = d => { buf += d.toString('utf8'); const parts = buf.split('\n'); buf = parts.pop(); parts.forEach(line); };
    ps.stdout.on('data', feed);
    ps.stderr.on('data', d => onEvent({ type: 'out', msg: d.toString('utf8').trim() }));
    ps.on('close', () => { if (buf) line(buf); fs.unlink(file, () => {}); resolve(results); });
  });
}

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

module.exports = { tweaks, profiles, byId, run, buildScript, createRestorePoint };
