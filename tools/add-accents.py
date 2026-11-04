# Gera o bloco de acentos em src/patches.js (os textos do .ps1 original vieram sem acento).
# Corrige apenas textos exibidos (nome, descricao, risco, beneficio), nunca os scripts. Uso: python tools/add-accents.py
import json, re, pathlib
W = """Maxima Máxima|maxima máxima|Otimizacao Otimização|otimizacao otimização|Otimizacoes Otimizações|otimizacoes otimizações|Configuracao Configuração|configuracao configuração|
Nucleos Núcleos|nucleos núcleos|nucleo núcleo|Servico Serviço|servico serviço|Servicos Serviços|servicos serviços|Politicas Políticas|politicas políticas|Politica Política|
Memoria Memória|memoria memória|Seguranca Segurança|seguranca segurança|Atualizacao Atualização|atualizacao atualização|Atualizacoes Atualizações|atualizacoes atualizações|
Notificacoes Notificações|notificacoes notificações|Notificacao Notificação|Conexao Conexão|conexao conexão|Conexoes Conexões|conexoes conexões|Aplicacoes Aplicações|aplicacoes aplicações|
Execucao Execução|execucao execução|Inicializacao Inicialização|inicializacao inicialização|Descricao Descrição|Informacoes Informações|Interferencias Interferências|interferencias interferências|
Latencia Latência|latencia latência|Aceleracao Aceleração|aceleracao aceleração|Animacoes Animações|animacoes animações|Transparencia Transparência|transparencia transparência|
Pagina Página|pagina página|Paginacao Paginação|paginacao paginação|Hibernacao Hibernação|hibernacao hibernação|Localizacao Localização|localizacao localização|
Historico Histórico|historico histórico|Diagnostico Diagnóstico|diagnostico diagnóstico|Automatico Automático|automatico automático|Automaticos Automáticos|automaticos automáticos|
Rapido Rápido|rapido rápido|Basico Básico|Ultima Última|ultima última|Unico Único|Util Útil|util útil|Nao Não|nao não|Voce Você|voce você|
Mitigacoes Mitigações|mitigacoes mitigações|Protecao Proteção|protecao proteção|Reducao Redução|reducao redução|Opcao Opção|opcao opção|Opcoes Opções|opcoes opções|
Sessao Sessão|sessao sessão|Versao Versão|versao versão|Funcao Função|funcao função|Funcoes Funções|funcoes funções|Operacao Operação|operacoes operações|
Padrao Padrão|padrao padrão|Area Área|area área|Sincronizacao Sincronização|sincronizacao sincronização|Gravacao Gravação|gravacao gravação|Reversao Reversão|reversao reversão|
Possivel Possível|possivel possível|Disponivel Disponível|disponivel disponível|Disponiveis Disponíveis|disponiveis disponíveis|Compativel Compatível|compativel compatível|
Dinamico Dinâmico|dinamico dinâmico|Tecnicas Técnicas|tecnicas técnicas|Tecnico Técnico|Basica Básica|Fisico Físico|fisico físico|fisica física|
Relatorio Relatório|relatorios relatórios|Relatorios Relatórios|Temporarios Temporários|temporarios temporários|Temporario Temporário|
Residuos Resíduos|residuos resíduos|Diretorio Diretório|Usuario Usuário|usuario usuário|Usuarios Usuários|Perifericos Periféricos|
Parametros Parâmetros|parametros parâmetros|Parametro Parâmetro|Variaveis Variáveis|Numero Número|numero número|Codigo Código|codigo código|
Gravacao Gravação|Excecao Exceção|Sugestoes Sugestões|sugestoes sugestões|Pre-instalados Pré-instalados|Pre-instalado Pré-instalado|Mantem Mantém|mantem mantém|Recepcao Recepção|recepcao recepção|Indexacao Indexação|indexacao indexação|Desfragmentacao Desfragmentação|desfragmentacao desfragmentação|Acoes Ações|acoes ações|Limitacoes Limitações|limitacoes limitações|Transmissao Transmissão|transmissao transmissão|Alteracoes Alterações|alteracoes alterações|Verificacao Verificação|Integracao Integração|Recuperacao Recuperação|Resolucao Resolução|Rotacao Rotação|Aplicacao Aplicação|aplicacao aplicação|Instalacao Instalação|instalacao instalação|Desinstalacao Desinstalação|Visualizacao Visualização|Sombras Sombras"""
pairs = {}
for item in W.replace('\n', '').split('|'):
    a, b = item.split(' ', 1)
    if a != b: pairs[a] = b
p = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'patches.js'
s = p.read_text(encoding='utf-8')
block = ("// ---------- acentos (gerado por tools/add-accents.py) ----------\n"
         "const ACCENTS = " + json.dumps(pairs, ensure_ascii=False) + ";\n"
         "const ACCENT_RE = new RegExp('\\\\b(' + Object.keys(ACCENTS).join('|') + ')\\\\b', 'g');\n"
         "const accent = t => (typeof t === 'string' ? t.replace(ACCENT_RE, w => ACCENTS[w]) : t);\n"
         "// ---------- fim dos acentos ----------\n")
s = re.sub(r"// ---------- acentos \(gerado.*?// ---------- fim dos acentos ----------\n", "", s, flags=re.S)
marker = "// ---------- aplicacao ----------"
assert marker in s
s = s.replace(marker, block + "\n" + marker, 1)
hook = "    for (const k of ['nome', 'desc', 'riskMsg', 'benefit']) t[k] = accent(t[k]);\n"
if hook not in s:
    old = "  // evidencia + notas\n  for (const t of tweaks) {\n"
    assert old in s
    s = s.replace(old, old + hook, 1)
p.write_text(s, encoding='utf-8')
print(f'{len(pairs)} palavras')
