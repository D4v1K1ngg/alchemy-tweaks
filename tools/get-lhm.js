// Instala o componente opcional de sensores (LibreHardwareMonitor) em vendor/lhm.
//   node tools/get-lhm.js           -> so mostra o que seria baixado (versao, arquivo, tamanho); NADA e baixado
//   node tools/get-lhm.js --yes     -> baixa a release oficial do GitHub, calcula o SHA-256, extrai as DLLs e grava vendor/lhm/SOURCE.json
// Fonte: https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases  (projeto de codigo aberto, licenca MPL-2.0)
const fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const { execFileSync } = require('child_process');

const REPO = 'LibreHardwareMonitor/LibreHardwareMonitor';
const OUT = path.join(__dirname, '..', 'vendor', 'lhm');
const yes = process.argv.includes('--yes');
const mb = n => (n / 1048576).toFixed(1) + ' MB';
// chamado de dentro do PowerShell 7, o Windows PowerShell herdaria os módulos dele e o Expand-Archive falha
const windowsEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'psmodulepath'));

(async () => {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { 'User-Agent': 'alchemy-tweaks-installer', Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status} ao consultar a release.`);
  const rel = await r.json();
  // a build .NET Framework (PowerShell 5.1 do Windows carrega essa); ignora as builds .NET moderno
  const asset = (rel.assets || []).find(a => /^LibreHardwareMonitor\.zip$/i.test(a.name)) || (rel.assets || []).find(a => /\.zip$/i.test(a.name) && !/net\d|core/i.test(a.name));
  if (!asset) throw new Error('Nenhum .zip encontrado na release: ' + (rel.assets || []).map(a => a.name).join(', '));
  console.log(`Projeto : ${REPO}`);
  console.log(`Versão  : ${rel.tag_name} (${(rel.published_at || '').slice(0, 10)})`);
  console.log(`Arquivo : ${asset.name} — ${mb(asset.size)}`);
  console.log(`Origem  : ${asset.browser_download_url}`);
  console.log(`Destino : ${OUT}`);
  console.log('\nAtenção: a biblioteca carrega um driver de kernel para ler a temperatura da CPU. Versões antigas usavam o WinRing0, que tem');
  console.log('vulnerabilidade conhecida e é bloqueado por antivírus; confira o que a versão acima usa antes de instalar em outros PCs.');
  if (!yes) { console.log('\nNada foi baixado. Para instalar: npm run get-sensors -- --yes'); return; }

  const buf = Buffer.from(await (await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'alchemy-tweaks-installer' } })).arrayBuffer());
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const zip = path.join(os.tmpdir(), `lhm-${Date.now()}.zip`); fs.writeFileSync(zip, buf);
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  execFileSync('powershell.exe', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${OUT}' -Force; Get-ChildItem '${OUT}' -Recurse -File | Unblock-File`], { stdio: 'inherit', env: windowsEnv() });
  fs.unlinkSync(zip);
  const dlls = fs.readdirSync(OUT).filter(f => /\.dll$/i.test(f));
  if (!dlls.includes('LibreHardwareMonitorLib.dll')) throw new Error('LibreHardwareMonitorLib.dll não veio no pacote; instalação abortada.');
  fs.writeFileSync(path.join(OUT, 'SOURCE.json'), JSON.stringify({ repo: REPO, version: rel.tag_name, file: asset.name, url: asset.browser_download_url, size: buf.length, sha256, installedAt: new Date().toISOString() }, null, 2));
  console.log(`\nInstalado: ${dlls.length} DLL(s) em vendor/lhm\nSHA-256 : ${sha256}\n(guarde esse hash para conferir a mesma versão nos outros PCs)`);
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
