// Últimos resultados dos testes (internet, hardware, Windows), para a tela e a IA consultarem depois.
const fs = require('fs');
const KEEP = 5;

const read = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };

// só resultados concluídos; as amostras (grandes) não são guardadas
function save(file, key, result) {
  if (!result || result.error || result.cancelled) return;
  const { samples, ...r } = result, data = read(file);
  data[key] = [...(data[key] || []), { at: new Date().toISOString(), ...r }].slice(-KEEP);
  try { fs.writeFileSync(file, JSON.stringify(data)); } catch {}
}

module.exports = { read, save };
