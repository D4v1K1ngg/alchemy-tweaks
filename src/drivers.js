// Drivers: o app NAO baixa nem instala nada. Detecta o hardware e aponta a pagina OFICIAL de cada fabricante.
const { spawn } = require('child_process');

const SITE = {
  NVIDIA: ['NVIDIA (placa de vídeo)', 'https://www.nvidia.com/Download/index.aspx'],
  AMDGPU: ['AMD Radeon (placa de vídeo) e chipset AMD', 'https://www.amd.com/en/support/download/drivers.html'],
  Intel: ['Intel (chipset, vídeo, Wi-Fi) — Driver & Support Assistant', 'https://www.intel.com/content/www/us/en/support/detect.html'],
  ASUS: ['ASUS (placa-mãe: áudio, rede, BIOS)', 'https://www.asus.com/support/download-center/'],
  MSI: ['MSI (placa-mãe: áudio, rede, BIOS)', 'https://www.msi.com/support/download/'],
  Gigabyte: ['Gigabyte (placa-mãe: áudio, rede, BIOS)', 'https://www.gigabyte.com/Support/Consumer/Download'],
  ASRock: ['ASRock (placa-mãe: áudio, rede, BIOS)', 'https://www.asrock.com/support/index.asp'],
  Dell: ['Dell (notebook/desktop de fábrica)', 'https://www.dell.com/support/home'],
  HP: ['HP (notebook/desktop de fábrica)', 'https://support.hp.com/drivers'],
  Lenovo: ['Lenovo (notebook/desktop de fábrica)', 'https://support.lenovo.com/'],
  Acer: ['Acer (notebook/desktop de fábrica)', 'https://www.acer.com/support'],
};
const ALLOWED = new Set(Object.values(SITE).map(([, u]) => new URL(u).hostname));
const allowed = url => { try { const u = new URL(url); return u.protocol === 'https:' && ALLOWED.has(u.hostname); } catch { return false; } };

// funcao pura: m = maquina do diagnostico (gpuVendor, cpuVendor, model), board = {maker, product}
function links(m = {}, board = {}) {
  const out = [], add = (k, why) => out.push({ key: k, nome: SITE[k][0], why, url: SITE[k][1] });
  const txt = `${m.model || ''} ${board.maker || ''}`;
  if (m.gpuVendor === 'NVIDIA') add('NVIDIA', `Sua placa: ${m.gpu}. Baixe o driver Game Ready ou Studio.`);
  else if (m.gpuVendor === 'AMD') add('AMDGPU', `Sua placa: ${m.gpu}. Baixe o Adrenalin.`);
  else if (m.gpuVendor === 'Intel') add('Intel', `Seu vídeo: ${m.gpu}.`);
  if (m.cpuVendor === 'AMD' && m.gpuVendor !== 'AMD') add('AMDGPU', `CPU ${m.cpu}: na mesma página, categoria "Chipset", está o driver de chipset AMD.`);
  if (m.cpuVendor === 'Intel' && m.gpuVendor !== 'Intel') add('Intel', `CPU ${m.cpu}: o assistente da Intel acha chipset e Wi-Fi.`);
  const mk = [['ASUS', /asus/i], ['MSI', /micro-star|msi/i], ['Gigabyte', /gigabyte/i], ['ASRock', /asrock/i], ['Dell', /dell/i], ['HP', /hewlett|\bhp\b/i], ['Lenovo', /lenovo/i], ['Acer', /acer/i]].find(([, re]) => re.test(txt));
  if (mk) add(mk[0], m.laptop || /dell|hp|lenovo|acer/i.test(mk[0]) ? `Modelo: ${m.model}. Fabricantes de notebook/PC de marca têm os drivers certos para o seu modelo.` : `Placa-mãe: ${board.maker} ${board.product || ''}. Procure pelo modelo da placa.`);
  return out;
}

const board = () => new Promise(resolve => {
  const p = spawn('powershell.exe', ['-NoProfile', '-Command', "$ErrorActionPreference='SilentlyContinue'; $b = Get-CimInstance Win32_BaseBoard; ConvertTo-Json -Compress @{ maker=[string]$b.Manufacturer; product=[string]$b.Product }"], { windowsHide: true });
  let o = ''; p.stdout.on('data', d => (o += d)); p.on('close', () => { try { resolve(JSON.parse(o)); } catch { resolve({}); } });
});

module.exports = { links, board, allowed };
