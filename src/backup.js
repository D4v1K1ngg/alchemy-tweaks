// Checklist de backup pre-formatacao: SOMENTE LEITURA. Mede o tamanho de onde ficam seus dados e avisa o que costuma ser esquecido.
// Nada e copiado, movido ou exportado aqui (por exemplo, as senhas de Wi-Fi nao saem do Windows: so contamos quantos perfis ha).
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');

// tamanho de uma pasta com orcamento de tempo; nao segue atalhos/junctions (evita laco e dupla contagem)
async function size(dir, ms = 6000) {
  const end = Date.now() + ms; let bytes = 0, files = 0, partial = false; const stack = [dir];
  while (stack.length) {
    if (Date.now() > end) { partial = true; break; }
    const d = stack.pop(); let ents; try { ents = await fs.promises.readdir(d, { withFileTypes: true }); } catch { continue; }
    await Promise.all(ents.map(async e => {
      const p = path.join(d, e.name);
      if (e.isSymbolicLink()) return;
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) { try { bytes += (await fs.promises.stat(p)).size; files++; } catch {} }
    }));
  }
  return { bytes, files, partial };
}

const ps = script => new Promise(res => {
  const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; ${script}`], { windowsHide: true });
  let o = ''; p.stdout.on('data', d => (o += d)); p.on('close', () => { try { res(JSON.parse(o)); } catch { res(null); } });
});

function spots(env = process.env) {
  const h = os.homedir(), L = env.LOCALAPPDATA || '', A = env.APPDATA || '', D = n => path.join(h, n);
  return [
    ['Seus arquivos', 'Documentos', D('Documents'), 'Contratos, planilhas, projetos.'], ['Seus arquivos', 'Área de trabalho', D('Desktop'), 'Tudo que está solto aqui some na formatação.'],
    ['Seus arquivos', 'Downloads', D('Downloads'), 'Instaladores e arquivos baixados.'], ['Seus arquivos', 'Imagens', D('Pictures'), ''], ['Seus arquivos', 'Vídeos', D('Videos'), ''], ['Seus arquivos', 'Músicas', D('Music'), ''],
    ['Navegadores', 'Google Chrome', path.join(L, 'Google', 'Chrome', 'User Data'), 'Favoritos e senhas: ative a sincronização da conta Google antes.'],
    ['Navegadores', 'Microsoft Edge', path.join(L, 'Microsoft', 'Edge', 'User Data'), 'Ative a sincronização da conta Microsoft.'],
    ['Navegadores', 'Opera GX', path.join(A, 'Opera Software', 'Opera GX Stable'), 'Ative a sincronização da conta Opera.'],
    ['Navegadores', 'Firefox', path.join(A, 'Mozilla', 'Firefox', 'Profiles'), 'Ative o Firefox Sync.'],
    ['Navegadores', 'Brave', path.join(L, 'BraveSoftware', 'Brave-Browser', 'User Data'), 'Ative o Sync do Brave.'],
    ['Jogos', 'Saves em Documentos\My Games', D(path.join('Documents', 'My Games')), 'Muitos jogos guardam o progresso aqui.'], ['Jogos', 'Saved Games', D('Saved Games'), 'Progresso de alguns jogos.'],
    ['Jogos', 'Steam (userdata)', path.join(env['ProgramFiles(x86)'] || 'C:\Program Files (x86)', 'Steam', 'userdata'), 'Configurações locais; os saves costumam ir para a nuvem da Steam.'],
    ['Desenvolvimento', 'Chaves SSH', D('.ssh'), 'Sem backup, você perde o acesso a servidores e repositórios.'], ['Desenvolvimento', 'Chaves GPG', D('.gnupg'), ''], ['Desenvolvimento', 'Configuração do Git', D('.gitconfig'), ''],
  ];
}

async function scan() {
  const items = [];
  await Promise.all(spots().map(async ([group, label, p, note], i) => {
    let st; try { st = await fs.promises.stat(p); } catch { return; }
    const s = st.isDirectory() ? await size(p) : { bytes: st.size, files: 1, partial: false };
    const cloud = /onedrive/i.test(fs.realpathSync.native?.(p) || p);
    items[i] = { id: `f${i}`, group, label, path: p, bytes: s.bytes, files: s.files, partial: s.partial, cloud, note: cloud ? 'Está no OneDrive: já fica na nuvem (confira se terminou de sincronizar).' : note };
  }));
  const [sys, wifi, drives] = await Promise.all([
    ps("$l = Get-CimInstance SoftwareLicensingProduct | Where-Object { $_.PartialProductKey -and $_.Name -like 'Windows*' } | Select-Object -First 1; $fw = [bool](Get-CimInstance SoftwareLicensingService).OA3xOriginalProductKey; ConvertTo-Json -Compress @{ activated = ($l.LicenseStatus -eq 1); firmwareKey = $fw }"),
    ps("$n = @(netsh wlan show profiles | Select-String 'All User Profile|Perfil de Todos os Usu').Count; ConvertTo-Json -Compress @{ n = $n }"),
    ps("ConvertTo-Json -Compress @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { @{ letter=$_.DeviceID; size=[double]$_.Size; free=[double]$_.FreeSpace; sys=($_.DeviceID -eq $env:SystemDrive) } })"),
  ]);
  const extra = [];
  if (sys) extra.push({ id: 'lic', group: 'Sistema', label: 'Licença do Windows', note: sys.firmwareKey ? 'Há uma chave embutida na placa-mãe: o Windows reativa sozinho depois de instalar a mesma edição.' : (sys.activated ? 'Ativado, mas sem chave na placa-mãe: confira se a licença está ligada à sua conta Microsoft (Configurações › Sistema › Ativação).' : 'O Windows não aparece ativado: guarde a chave/licença antes de formatar.'), warn: !sys.firmwareKey });
  if (wifi?.n) extra.push({ id: 'wifi', group: 'Sistema', label: `Redes Wi-Fi salvas (${wifi.n})`, note: 'Para não redigitar as senhas, exporte com: netsh wlan export profile key=clear folder=<pendrive>. Atenção: o arquivo guarda as senhas em texto, mantenha-o só no pendrive e apague depois.', warn: false });
  return { items: items.filter(Boolean), extra, drives: [].concat(drives || []) };
}

module.exports = { scan, size, spots };
