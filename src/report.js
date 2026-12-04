// Relatório de problema para o fórum de suporte: monta e limpa dados pessoais. Funções puras; quem lê o PC é o main.js.
// A pessoa ainda vê o texto (e pode apagar o que quiser) antes de copiar.
const LIMIT = 1500;   // sobra espaço para a descrição numa mensagem de 2000 caracteres do Discord

// linhas do log que citam arquivos da pessoa (nomes de fotos, documentos, perfis) ficam de fora
const PRIVATE_LINE = /\] \[\w+\] (Espaço|Capa de|Perfil)/;

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function sanitize(text, names = []) {
  let t = String(text || '')
    // do começo do caminho até o fim da linha: nomes de pasta têm espaços, então não dá para saber onde acaba
    .replace(/(?<![A-Za-z])[A-Za-z]:[\\/][^"\r\n]*/g, '<caminho>')
    .replace(/\\\\[\w.$-]+\\[^"\r\n]*/g, '<caminho>')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<e-mail>')
    .replace(/S-1-5-21(-\d+)+/g, '<usuario>')
    .replace(/\b(?:[0-9a-f]{2}-){5}[0-9a-f]{2}\b/gi, '<mac>')
    .replace(/\b(?:[0-9a-f]{0,4}:){3,7}[0-9a-f]{0,4}\b/gi, '<ip>')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '<ip>');
  // usuário do Windows, nome do PC e o nome digitado no app
  // os mais longos primeiro: "Joana Silva" antes de "joana"
  for (const n of names.filter(n => n && n.length >= 3).sort((a, b) => b.length - a.length)) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc(n)}(?![\\p{L}\\p{N}])`, 'giu'), '<nome>');
  return t;
}

// logs: do mais antigo para o mais novo; o último é a sessão atual
function build({ version, hardware = '', logs = [], names = [] }) {
  const short = l => (l.length > 160 ? l.slice(0, 157) + '…' : l);
  const clean = lines => lines.filter(l => l && !PRIVATE_LINE.test(l)).map(l => short(sanitize(l.trimEnd(), names)));
  const failures = clean(logs.flat().filter(l => /\] \[(WARN|ERROR)\]/.test(l))).slice(-12);
  const recent = clean(logs.at(-1) || []).filter(l => !failures.includes(l)).slice(-8);
  const hw = sanitize(hardware, names);
  const head = `Alchemy Tweaks ${version}\n${hw.length > 700 ? hw.slice(0, 697) + '…' : hw || 'Dados do PC não lidos.'}`;
  const join = () => [head, failures.length ? `\nFalhas no log:\n${failures.join('\n')}` : '\nSem falhas no log.', recent.length ? `\nÚltimas linhas:\n${recent.join('\n')}` : ''].filter(Boolean).join('\n');
  // sem espaço, saem primeiro as linhas mais antigas
  while (join().length > LIMIT && (recent.length || failures.length)) (recent.length ? recent : failures).shift();
  return join();
}

module.exports = { sanitize, build, LIMIT };
