// Instala o PresentMon (Intel, codigo aberto, MIT) em vendor/presentmon para o Analisador de jogo.
//   node tools/get-presentmon.js          -> so mostra versao/arquivo/tamanho; NADA e baixado
//   node tools/get-presentmon.js --yes    -> baixa o .exe da release oficial, confere a assinatura digital, grava SHA-256 em SOURCE.json
// Fonte: https://github.com/GameTechDev/PresentMon/releases
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');

const REPO = 'GameTechDev/PresentMon';
const OUT = path.join(__dirname, '..', 'vendor', 'presentmon');
const yes = process.argv.includes('--yes');
const mb = n => (n / 1048576).toFixed(1) + ' MB';

(async () => {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { 'User-Agent': 'alchemy-tweaks-installer', Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status} ao consultar a release.`);
  const rel = await r.json();
  const asset = (rel.assets || []).find(a => /^PresentMon-[\d.]+-x64\.exe$/i.test(a.name));
  if (!asset) throw new Error('PresentMon-x.y.z-x64.exe não encontrado na release: ' + (rel.assets || []).map(a => a.name).join(', '));
  console.log(`Projeto : ${REPO}\nVersão  : ${rel.tag_name} (${(rel.published_at || '').slice(0, 10)})\nArquivo : ${asset.name} — ${mb(asset.size)}\nOrigem  : ${asset.browser_download_url}\nDestino : ${OUT}`);
  if (!yes) { console.log('\nNada foi baixado. Para instalar: npm run get-presentmon -- --yes'); return; }

  const buf = Buffer.from(await (await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'alchemy-tweaks-installer' } })).arrayBuffer());
  if (buf.length !== asset.size) throw new Error(`Tamanho diferente do anunciado (${buf.length} ≠ ${asset.size}); download descartado.`);
  if (buf.subarray(0, 2).toString('latin1') !== 'MZ') throw new Error('O arquivo baixado não é um executável do Windows; descartado.');
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const exe = path.join(OUT, 'PresentMon.exe'); fs.writeFileSync(exe, buf);
  // assinatura digital (somente leitura): quem assinou e se esta valida
  let sig = 'desconhecida';
  try { sig = execFileSync('powershell.exe', ['-NoProfile', '-Command', `$s = Get-AuthenticodeSignature -LiteralPath '${exe}'; $s.Status.ToString() + ' | ' + $s.SignerCertificate.Subject`], { encoding: 'utf8' }).trim(); } catch {}
  fs.writeFileSync(path.join(OUT, 'SOURCE.json'), JSON.stringify({ repo: REPO, version: rel.tag_name, file: asset.name, url: asset.browser_download_url, size: buf.length, sha256, signature: sig, installedAt: new Date().toISOString() }, null, 2));
  console.log(`\nInstalado: ${exe}\nSHA-256  : ${sha256}\nAssinatura: ${sig}`);
  if (!/^Valid/i.test(sig)) console.log('ATENÇÃO: a assinatura digital não está válida; não use este arquivo sem conferir a origem.');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
