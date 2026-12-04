// "Desfazer de verdade": roda de verdade o motor numa chave de teste do usuário (criada e apagada aqui) e num
// registro de reversão temporário. Nenhum ajuste do catálogo é executado.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const e = require('../src/engine');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alchemy-undo-'));
const K = 'HKCU\\Software\\AlchemyTweaksTest', P = 'HKCU:\\Software\\AlchemyTweaksTest';
const isolate = `$global:StateDir = ${e.psq(dir)}; $global:RollbackStatePath = Join-Path $global:StateDir 'rollback-state.json'; Initialize-RollbackState | Out-Null`;
const dump = `$k = Get-Item -LiteralPath '${P}'; Write-Output ('DUMP ' + ((@($k.GetValueNames()) | Sort-Object | ForEach-Object { "$_/$($k.GetValueKind($_))/" + (@($k.GetValue($_, $null, 'DoNotExpandEnvironmentNames')) -join ',') }) -join ' ; '))`;
const setup = `Remove-Item -LiteralPath '${P}' -Recurse -Force -ErrorAction SilentlyContinue
New-Item -Path '${P}' -Force | Out-Null
foreach ($v in @(@('num','DWord',5), @('max','DWord',-1), @('big','QWord',9000000000), @('txt','String','antes'), @('exp','ExpandString','%TEMP%\\x'), @('vazio','String',''), @('bin','Binary',[byte[]](1,2,255)), @('um','Binary',[byte[]](7)), @('multi','MultiString',[string[]]('a','b')), @('uma','MultiString',[string[]]('so')))) { New-ItemProperty -LiteralPath '${P}' -Name $v[0] -PropertyType $v[1] -Value $v[2] -Force | Out-Null }
New-ItemProperty -LiteralPath '${P}' -Name '(default)' -PropertyType String -Value 'padrao antigo' -Force | Out-Null`;
const change = `foreach ($n in 'num','max','big','txt','exp','vazio','bin','um','multi','uma','novo') { reg add '${K}' /v $n /t REG_DWORD /d 1 /f | Out-Null }
reg add '${K}' /ve /t REG_SZ /d 'novo padrao' /f | Out-Null`;

async function run(...blocks) {
  const out = [];
  const results = await e.runBlocks(blocks.map((script, i) => ({ id: `t${i}`, action: 'apply', script })), ev => { if (ev.type === 'out' || ev.type === 'log') out.push(ev.msg); });
  return { results, out, dumps: out.filter(l => l.startsWith('DUMP ')) };
}

(async () => {
  try {
    // 1) aplicar duas vezes (a segunda já consta como aplicado) e reverter em outro processo: volta idêntico
    const a = await run(`${isolate}\n${setup}\n${dump}`, `Start-Capture 'x' $true\n${change}`, `Start-Capture 'x' $false\n${change}\n${dump}`);
    assert(a.results.every(r => r.ok), JSON.stringify(a.results));
    const original = a.dumps[0];
    assert.notStrictEqual(a.dumps[1], original);
    const b = await run(`${isolate}\nInvoke-Revert 'x' { reg add '${K}' /v num /t REG_DWORD /d 99 /f | Out-Null }\n${dump}\nif (Get-TweakRollbackSnapshot 'auto:x') { throw 'registro nao apagado' }`);
    assert(b.results[0].ok, `${b.results[0].error} ${b.out.join(' | ')}`);
    assert.strictEqual(b.dumps[0], original);

    // 2) já aplicado sem valor guardado: não captura (guardaria o valor ajustado); reverter usa só o script do catálogo
    const c = await run(`${isolate}\n${setup}`, `Start-Capture 'y' $false\n${change}`, `if (Get-TweakRollbackSnapshot 'auto:y') { throw 'capturou' }\nInvoke-Revert 'y' { reg add '${K}' /v num /t REG_DWORD /d 3 /f | Out-Null }\n${dump}`);
    assert(c.results.every(r => r.ok), JSON.stringify(c.results)); assert(/num\/DWord\/3/.test(c.dumps[0]));

    // 3) dois ajustes no mesmo valor: o segundo herda o original verdadeiro
    const d = await run(`${isolate}\n${setup}\n${dump}`, `Start-Capture 'p' $true\n${change}`, `Start-Capture 'q' $true\n${change}`, `Invoke-Revert 'q' { }\n${dump}`);
    assert(d.results.every(r => r.ok), JSON.stringify(d.results)); assert.strictEqual(d.dumps[1], d.dumps[0]);

    // 4) sem conseguir salvar o valor anterior, nada é escrito
    const blocked = path.join(dir, 'arquivo'); fs.writeFileSync(blocked, 'x');
    const f = await run(`${setup}\n$global:StateDir = ${e.psq(blocked)}; $global:RollbackStatePath = Join-Path $global:StateDir 's.json'; $global:RollbackState = @{}`, `Start-Capture 'z' $true\nreg add '${K}' /v num /t REG_DWORD /d 1 /f | Out-Null`, dump);
    assert(!f.results[1].ok && /nao foi aplicado/.test(f.results[1].error), JSON.stringify(f.results[1])); assert(/num\/DWord\/5/.test(f.dumps[0]));

    // 5) o erro do script de reversão aparece quando não há valor guardado
    const g = await run(`${isolate}\nInvoke-Revert 'nada' { throw 'quebrou' }`);
    assert(!g.results[0].ok && /quebrou/.test(g.results[0].error));

    // 6) leitura (somente leitura) dos outros tipos neste Windows
    const h = await run(`foreach ($i in @(@{Type='svc';N='SysMain'}, @{Type='task';N='Microsoft\\Windows\\Defrag\\ScheduledDefrag'}, @{Type='bcd';N='numproc'}, @{Type='mp';N='ScanScheduleDay'}, @{Type='fw';N='Private'}, @{Type='svc';N='NaoExiste123'})) { try { Write-Output ('READ ' + $i.Type + ' ' + (Get-CaptureFingerprint (Read-CaptureItem $i))) } catch { Write-Output ('FAIL ' + $i.Type + ' ' + $_) } }
foreach ($a in @(Get-NetAdapter | Where-Object Status -eq 'Up' | Select-Object -First 1)) { foreach ($t in 'dns','bind','lso') { try { Write-Output ('READ ' + $t + ' ' + (Get-CaptureFingerprint (Read-CaptureItem @{Type=$t;N=$a.Name}))) } catch { Write-Output ('FAIL ' + $t + ' ' + $_) } } }`);
    const reads = h.out.filter(l => /^(READ|FAIL) /.test(l));
    console.log(reads.join('\n'));
    assert(reads.some(l => /^READ svc .*Exists=True/.test(l)) || reads.some(l => l.startsWith('FAIL')), reads.join('|'));

    // 6b) tarefa agendada de verdade (de teste, criada e apagada aqui; precisa de administrador): desliga e volta
    const T = 'AlchemyTweaksTeste';
    const j = await run(`${isolate}\nRegister-ScheduledTask -TaskName '${T}' -Action (New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c exit') -Force -ErrorAction Stop | Out-Null`,
      `Start-Capture 't' $true\nschtasks /Change /TN '${T}' /Disable 2>$null | Out-Null\nif ((Get-ScheduledTask -TaskName '${T}').State -ne 'Disabled') { throw 'nao desligou' }`,
      `Invoke-Revert 't' { }\nif ((Get-ScheduledTask -TaskName '${T}').State -eq 'Disabled') { throw 'nao voltou' }`);
    await run(`Unregister-ScheduledTask -TaskName '${T}' -Confirm:$false -ErrorAction SilentlyContinue`);
    if (j.results[0].ok) assert(j.results.every(r => r.ok), JSON.stringify(j.results)); else console.log('tarefa de teste pulada (sem administrador)');

    // 6c) #114 (memória virtual): o script antigo gravava na classe WMI e sempre falhava. Aqui o CIM é falso (nada muda
    // no PC); o valor PagingFiles de verdade é só lido e guardado
    const m = e.byId.get('114');
    const k = await run(`${isolate}
$global:FakeAuto = $false
function Get-CimInstance { [pscustomobject]@{ AutomaticManagedPagefile = $global:FakeAuto } }
function Set-CimInstance { $global:FakeAuto = $true }
Start-Capture '114' $true
Add-ExtraCapture '114'
${m.apply}
if (-not $global:FakeAuto) { throw 'nao mudou' }
if (@(Get-CaptureItems '114').Count -ne 1) { throw 'nao guardou o PagingFiles' }
$global:CaptureId = $null
Invoke-Revert '114' {
${m.remove}
}
if (Get-TweakRollbackSnapshot 'auto:114') { throw 'nao apagou' }`,
      `${isolate}
Invoke-Revert '114' {
${m.remove}
}`);
    assert(k.results[0].ok, `${k.results[0].error} ${k.out.join(' | ')}`);
    assert(!k.results[1].ok && /Sem valor guardado/.test(k.results[1].error), 'sem valor guardado não pode fingir que reverteu');
    assert(!e.tweaks.some(t => /\[wmiclass\]/i.test(t.apply + t.remove)), 'propriedade gravada na classe WMI não funciona');

    // 6d) falhas vistas num PC real: #06 ("Sem Suporte") e #130 ("Acesso negado"), com powercfg e reg falsos
    const t06 = e.byId.get('06'), t130 = e.byId.get('130');
    const fakes = `$global:calls = @()
function powercfg { $global:calls += ('powercfg ' + ($args -join ' ')); if ($args[0] -eq '-setactive' -and $global:refuse) { throw 'Sem Suporte' } }
function reg { $global:calls += ('reg ' + ($args -join ' ')); if ($global:denyWidgets -and ($args -contains 'TaskbarDa')) { throw 'ERRO: Acesso negado.' } }
function Get-ActivePowerSchemeGuid { '381b4222-f694-41f0-9685-ff5bb260df2e' }`;
    const said = o => o.out.filter(l => l.startsWith('CALL ')).join('\n');
    const dumpCalls = '\n$global:calls | ForEach-Object { Write-Output ("CALL " + $_) }';
    const p1 = await run(`${isolate}\n${fakes}\n$global:refuse = $true\ntry {\n${t06.apply}\n} catch { Write-Output ('CALL erro ' + $_) }${dumpCalls}`);
    assert(/erro Este PC nao aceita o plano Desempenho Maximo/.test(said(p1)) && /powercfg -delete a1c4e5b0/.test(said(p1)) && !/PowerThrottlingOff/.test(said(p1)), said(p1));
    const p2 = await run(`${isolate}\n${fakes}\n$global:refuse = $false\n${t06.apply}${dumpCalls}`);
    assert(p2.results[0].ok && /duplicatescheme e9a42b02-\S+ a1c4e5b0/.test(said(p2)) && /-setactive a1c4e5b0/.test(said(p2)) && !/-setactive e9a42b02/.test(said(p2)) && /PowerThrottlingOff/.test(said(p2)), said(p2));
    const p3 = await run(`${fakes}\n$global:denyWidgets = $true\n${t130.apply}${dumpCalls}`);
    assert(p3.results[0].ok && /SearchboxTaskbarMode/.test(said(p3)) && /TaskbarMn/.test(said(p3)) && /Policies\\Microsoft\\Dsh/.test(said(p3)), said(p3));
    const p4 = await run(`${fakes}\n$global:denyWidgets = $false\n${t130.apply}${dumpCalls}`);
    assert(p4.results[0].ok && !/Dsh/.test(said(p4)), said(p4));

    // 7) o script gerado do catálogo guarda no apply só o que ainda não consta aplicado e envolve a reversão
    assert(/Start-Capture '01' \$true/.test(e.buildScript(['01'], 'apply')) && /Start-Capture '01' \$false/.test(e.buildScript(['01'], 'apply', { '01': 1 })) && /Invoke-Revert '01'/.test(e.buildScript(['01'], 'remove')));
    for (const t of e.tweaks) assert(/Get-TweakRollbackSnapshot/.test(t.apply) || !/(?<!Save-)Set-TweakRollbackSnapshot\s+["']/.test(t.apply), `#${t.id} regrava o original`);
    // todos os scripts gerados continuam sendo PowerShell válido
    for (const action of ['apply', 'remove']) {
      const file = path.join(dir, `${action}.ps1`); fs.writeFileSync(file, e.buildScript(e.tweaks.map(t => t.id), action), 'utf8');
      const errors = require('child_process').execFileSync('powershell.exe', ['-NoProfile', '-Command', `$err = $null; [void][System.Management.Automation.Language.Parser]::ParseFile(${e.psq(file)}, [ref]$null, [ref]$err); $err.Count`], { encoding: 'utf8' }).trim();
      assert.strictEqual(errors, '0', `${action}: ${errors} erro(s) de sintaxe`);
    }
    console.log('undo OK');
  } finally {
    await run(`Remove-Item -LiteralPath '${P}' -Recurse -Force -ErrorAction SilentlyContinue`);
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
