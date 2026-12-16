// Busca na web, sem rede: leitura dos resultados, trava de endereços internos, trechos e a oferta.
const assert = require('assert');
const W = require('../src/web-search');

const html = `<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexemplo.com.br%2Ftela&amp;rut=x">Tela <b>azul</b></a>
<a class="result__snippet" href="#">Como resolver a tela azul</a>
<a class="result__a" href="https://duckduckgo.com/y.js?ad=1">anúncio</a><a class="result__snippet" href="#">ad</a>
<a class="result__a" href="http://192.168.0.1/">roteador</a><a class="result__snippet" href="#">x</a>`;
assert.deepStrictEqual(W.parseResults(html), [{ url: 'https://exemplo.com.br/tela', title: 'Tela azul', snippet: 'Como resolver a tela azul' }]);
assert.strictEqual(W.parseResults(`<a href="https://a.com/p" class='result-link'>A</a><td class='result-snippet'>s</td>`)[0].snippet, 's');

for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.1.1', '::1', 'fe80::1', '::ffff:127.0.0.1']) assert(W.privateIp(ip), ip);
assert(!W.privateIp('8.8.8.8') && !W.privateIp('2606:4700::1111'));
for (const u of ['file:///c:/x', 'http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'http://2130706433/', 'http://roteador/', 'http://a.com:8080/', 'http://u:s@a.com/', 'javascript:alert(1)']) assert(!W.webUrl(u), u);
assert(W.webUrl('https://learn.microsoft.com/pt-br/x'));

const text = W.pageText('<nav><p>Menu que não interessa a ninguém, mesmo sendo comprido</p></nav><script>x()</script><p>O erro de tela azul costuma vir de um driver com defeito &amp; de memória.</p><p>curto</p>');
assert.strictEqual(text, 'O erro de tela azul costuma vir de um driver com defeito & de memória.');
assert(W.passages(('uma linha bem comprida sobre o assunto '.repeat(3) + '\n').repeat(40)).every(p => p.length <= 700));

assert(W.shouldOffer('qual o preço da RTX 6070?', 2, false) && W.shouldOffer('meu fone dá erro', 0, true));
assert(!W.shouldOffer('meu pc dá tela azul', 2, true) && !W.shouldOffer('o que é SSD?', 0, false));

assert.deepStrictEqual(W.parseQueries('1. "valor Win32PrioritySeparation"\n- Win32PrioritySeparation gaming\nConsultas:\n\nx\nwin32 reddit\nquarta consulta'), ['valor Win32PrioritySeparation', 'Win32PrioritySeparation gaming', 'win32 reddit']);
for (const q of ['pesquisa na web pra min', 'procure nos fóruns o que dizem', 'pesquisa na internet nos furuns da comunidade', 'Pesquise na web: tela azul']) assert(W.wantsWeb(q), q);
for (const q of ['como procurar drivers na internet?', 'não pesquise na web', 'meu pc está sem internet', 'faça um teste de internet']) assert(!W.wantsWeb(q), q);
const pg = (u) => ({ url: u });
assert.deepStrictEqual(W.merge([[pg('https://a.com/1'), pg('https://a.com/2'), pg('https://a.com/3')], [pg('https://b.com/1'), pg('https://a.com/1')]]).map(p => p.url), ['https://a.com/1', 'https://b.com/1', 'https://a.com/2']);

(async () => {
  const page = (body, type = 'text/html; charset=utf-8', status = 200, location) => ({ ok: status === 200, status, headers: { get: h => (h === 'location' ? location : type) }, body: [Buffer.from(body)], text: async () => body });
  const asked = [];
  const fetcher = async url => { asked.push(url); return url.includes('duckduckgo') ? page(html) : url === 'https://exemplo.com.br/tela' ? page('', '', 302, 'http://intranet.exemplo.com.br/') : page('<p>segredo da rede interna que não pode aparecer aqui</p>'); };
  const lookup = async host => [{ address: host.startsWith('intranet') ? '10.0.0.5' : '93.184.216.34' }];
  // o redirecionamento para um endereço interno não é seguido; sobra o resumo do buscador
  const r = await W.research('tela azul', { fetcher, lookup });
  assert.deepStrictEqual(r.passages, [{ tag: 'W1', text: 'Como resolver a tela azul' }]);
  assert.strictEqual(r.sources[0].url, 'https://exemplo.com.br/tela');
  assert(!asked.some(u => u.includes('intranet')));
  assert((await W.research('x', { fetcher: async () => page('', 'text/html', 202), lookup })).error.includes('recusou'));
  console.log('web OK');
})();
