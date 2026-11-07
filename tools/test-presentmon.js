// PresentMon: analise com CSVs sinteticos (v2) e captura REAL de 8 s no dwm.exe (o compositor do Windows, que sempre apresenta quadros).
const assert = require('assert');
const pm = require('../src/presentmon');

// ---- CSV sintetico no formato do PresentMon 2.x: jogo preso a GPU a ~100 FPS com alguns picos ----
const head = 'Application,ProcessID,SwapChainAddress,PresentRuntime,SyncInterval,PresentFlags,AllowsTearing,PresentMode,FrameType,CPUStartTime,FrameTime,CPUBusy,CPUWait,GPULatency,GPUTime,GPUBusy,GPUWait,VideoBusy,DisplayLatency,DisplayedTime';
const row = (ft, cpu, gpu, mode = 'Hardware: Independent Flip', sync = 0) => `game.exe,100,0x1,DXGI,${sync},0,1,${mode},Application,0,${ft},${cpu},${ft - cpu},${gpu},${gpu},${gpu},0,0,${ft + 5},${ft}`;
const mk = (n, ft, cpu, gpu, extra = [], mode, sync) => [head, ...Array.from({ length: n }, (_, i) => row(extra[i] ?? ft, cpu, gpu, mode, sync))].join('\n');

let a = pm.analyze(pm.parseCsv(mk(1000, 10, 3, 9.2)));
assert(a.ok); assert.strictEqual(a.fpsAvg, 100); assert.strictEqual(a.bound, 'gpu', 'GPU 92% ocupada => gargalo de GPU');
assert.strictEqual(a.ftP50, 10); assert.strictEqual(a.stutters, 0); assert(a.advice.some(t => /Frametime estável/.test(t)));
assert.strictEqual(a.mode, 'Hardware: Independent Flip');

a = pm.analyze(pm.parseCsv(mk(1000, 10, 9.4, 4)));
assert.strictEqual(a.bound, 'cpu', 'CPU 94%, GPU 40% => gargalo de CPU');

// FPS colado na taxa do monitor com CPU "ocupada" (como numa animacao real a 144 Hz): e teto, nao gargalo de CPU
a = pm.analyze(pm.parseCsv(mk(1000, 6.94, 6.5, 0.5)), { refreshHz: 144 }); assert.strictEqual(a.bound, 'cap');
// preso em V-Sync a 144 Hz (6,94 ms), com folga de CPU/GPU
a = pm.analyze(pm.parseCsv(mk(1000, 6.94, 2, 3, [], 'Hardware: Independent Flip', 1)));
assert.strictEqual(a.bound, 'cap'); assert(/V-Sync/.test(a.title));
a = pm.analyze(pm.parseCsv(mk(1000, 6.94, 2, 3)), { refreshHz: 144 }); assert.strictEqual(a.bound, 'cap', 'FPS colado na taxa do monitor');

// picos: 20 quadros de 60 ms em 1000 => 1% low despenca e p99 > 2x mediana
const spikes = Array.from({ length: 1000 }, (_, i) => (i % 50 === 0 ? 60 : 10));
a = pm.analyze(pm.parseCsv(mk(1000, 10, 3, 6, spikes)));
assert.strictEqual(a.stutters, 20); assert(a.fps1Low < a.fpsAvg * 0.5, `1% low ${a.fps1Low} deveria ser bem menor que ${a.fpsAvg}`);
assert(a.fps01Low <= a.fps1Low); assert(a.ftMax === 60 && a.series.length <= 240 && Math.max(...a.series) === 60, 'serie preserva os picos');
assert(a.advice.some(t => /picos de frametime/.test(t)) && a.advice.some(t => /1% low/.test(t)));

// formato REAL do PresentMon 2.6 (BOM + colunas Ms*, valores NA), como capturado numa animacao a 144 Hz neste PC
const real = ['﻿Application,ProcessID,SwapChainAddress,PresentRuntime,SyncInterval,PresentFlags,AllowsTearing,PresentMode,TimeInMs,MsBetweenSimulationStart,MsBetweenPresents,MsBetweenDisplayChange,MsInPresentAPI,MsRenderPresentLatency,MsUntilDisplayed,CPUStartTimeInMs,MsBetweenAppStart,MsCPUBusy,MsCPUWait,MsGPULatency,MsGPUTime,MsGPUBusy,MsGPUWait',
  ...Array.from({ length: 300 }, (_, i) => `electron.exe,6656,0x1,DXGI,0,0,0,Composed: Flip,${(10.38 + i * 6.94).toFixed(3)},NA,6.94,6.95,0.40,0.51,13.7,3.9,6.9,${i % 100 === 0 ? 6.9 : 3.2},0.40,6.5,0.48,0.45,0.02`)].join('\n');
a = pm.analyze(pm.parseCsv(real));
assert(a.ok && a.fpsAvg === 144.1 && a.mode === 'Composed: Flip' && a.gpuBusy < 1 && a.droppedPct === null, JSON.stringify([a.ok, a.fpsAvg, a.mode, a.gpuBusy]));
a = pm.analyze(pm.parseCsv(real), { refreshHz: 144 }); assert.strictEqual(a.bound, 'cap', 'GPU a 6% e FPS colado em 144 Hz => limitado'); assert(a.advice.some(t => /compõe/.test(t)));

// formato 1.x e poucos quadros
a = pm.analyze(pm.parseCsv('Application,msBetweenPresents,msGPUActive,msUntilDisplayed,Dropped,PresentMode\n' + Array.from({ length: 200 }, (_, i) => `g.exe,8,7.5,12,${i % 20 === 0 ? 1 : 0},Composed: Flip`).join('\n')));
assert(a.ok && a.fpsAvg === 125 && a.droppedPct === 5 && a.bound === 'gpu'); assert(a.advice.some(t => /Composed|compõe/.test(t)));
a = pm.analyze(pm.parseCsv(mk(10, 10, 3, 5))); assert.strictEqual(a.ok, false); assert(/Poucos quadros/.test(a.error));
assert.deepStrictEqual(pm.parseCsv(''), []);
console.log('analise (v2, v1, picos, V-Sync, poucos quadros) OK');

(async () => {
  console.log('instalado:', pm.installed(), pm.installed() ? JSON.stringify(pm.info()) : '');
  const procs = await pm.listWindowed(); console.log(`processos com janela: ${procs.length} (${procs.slice(0, 5).map(p => p.name).join(', ')})`);
  assert(procs.length > 0);
  await assert.rejects(() => pm.capture({ process: 'x;y.exe', seconds: 5 }, () => {}), /inválido/);
  if (!pm.installed()) return console.log('PresentMon ausente: captura real pulada. OK');
  let ticks = 0; const t0 = Date.now();
  const r = await pm.capture({ process: 'dwm.exe', seconds: 8 }, e => e.type === 'tick' && ticks++);
  console.log(`captura real (dwm.exe, ${((Date.now() - t0) / 1000).toFixed(1)} s, ${ticks} ticks):`, r.ok ? `${r.frames} quadros · ${r.fpsAvg} FPS · 1% low ${r.fps1Low} · p99 ${r.ftP99} ms · modo ${r.mode} · ${r.title}` : r.error || JSON.stringify(r));
  assert(ticks >= 5); assert(r.process === 'dwm.exe');
  if (process.argv.includes('--live')) {
    // gera quadros de verdade: abre o proprio app com uma animacao e captura o electron.exe (a janela aparece por ~16 s)
    const { spawn } = require('child_process'), os = require('os'), path = require('path');
    const anim = "(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:200px;height:200px;background:#e8b64c;z-index:99999'; document.body.append(d); let x = 0; const f = () => { x = (x + 6) % 900; d.style.transform = 'translateX(' + x + 'px)'; requestAnimationFrame(f); }; f(); return new Promise(r => setTimeout(r, 15000)); })()";
    const app = spawn(require('electron'), [path.join(__dirname, '..')], { env: { ...process.env, ALCHEMY_NO_LHM: '1', ALCHEMY_SHOT: path.join(os.tmpdir(), 'pm-live.png'), ALCHEMY_SHOT_DELAY: '1500', ALCHEMY_SHOT_JS: anim }, stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 4000));
    const live = await pm.capture({ process: 'electron.exe', seconds: 8, refreshHz: 144 }, () => {});
    app.kill();
    console.log('captura REAL com animacao:', live.ok ? `${live.frames} quadros · ${live.fpsAvg} FPS médios · 1% low ${live.fps1Low} · 0,1% low ${live.fps01Low} · frametime p50 ${live.ftP50} ms / p99 ${live.ftP99} ms · CPU busy ${live.cpuBusy} ms · GPU busy ${live.gpuBusy} ms · modo ${live.mode}
  => ${live.title}: ${live.advice[0]}` : live.error);
    assert(live.ok && live.frames > 200 && live.fpsAvg > 20, 'deveria capturar centenas de quadros da animacao');
  }
  console.log('OK');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
