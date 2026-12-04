// Correcoes e acrescimos sobre data/tweaks.json (que e extraido do .ps1 original e pode ser regerado):
//  - evidencia por tweak (real / small / none / harmful) e ajuste dos perfis para nao conter placebo nem itens perigosos;
//  - reversoes erradas do original corrigidas (#17, #46, #80, #110);
//  - tweaks novos (140+), todos com snapshot do valor original.
const { NAMES, CATS, DUP, SAME, TEXTS } = require('./catalog');
const q = s => `'${String(s).replace(/'/g, "''")}'`;

// ---------- evidencia ----------
const EVIDENCE = {
  // sem efeito mensuravel no Windows 10/11 (chaves ignoradas, recursos removidos ou nunca documentados)
  none: ['98', '150', '04', '15', '16', '17', '21', '22', '23', '24', '30', '39', '46', '48', '76', '115'],
  // funciona, mas o ganho e pequeno ou depende de hardware/jogo
  small: ['149', '151', '01', '07', '08', '10', '12', '14', '19', '20', '25', '26', '29', '44', '77', '78', '82', '83', '84'],
  // piora seguranca, diagnostico ou compatibilidade sem ganho que compense
  harmful: ['54', '97', '108', '28', '80', '81', '88', '106', '109', '110'],
};
const EVIDENCE_NOTE = {
  none: 'Sem efeito mensurável no Windows 10/11: a chave é ignorada, o recurso foi removido ou nunca foi documentado. Fica disponível só por compatibilidade.',
  small: 'Funciona, mas o ganho costuma ser pequeno ou depende do hardware e do jogo. Meça com o Benchmark antes de manter.',
  harmful: 'Reduz segurança, diagnóstico ou compatibilidade sem ganho que compense. Não entra em nenhum perfil; só aplique conscientemente.',
};
// itens com troca de conforto/funcionalidade: ficam fora dos perfis Agressivo/E-sport/Competitivo (aplicar so manualmente)
const MANUAL_ONLY = ['149', '150', '151', '10', '27', '34', '99', '100', '102', '103', '107', '108', '113', '119', '120', '121'];

// ---------- geradores ----------
// valores de registro com snapshot guardado uma unica vez (reaplicar nao perde o original)
function regTweak(id, vals) {
  const snap = vals.map((v, i) => `V${i} = Get-RegistryValueSnapshot -Path ${q(v.path)} -Name ${q(v.name)}`).join('\n    ');
  const apply = `if (-not (Get-TweakRollbackSnapshot ${q(id)})) { Set-TweakRollbackSnapshot ${q(id)} @{\n    ${snap}\n} }
${vals.map(v => `if (-not (Test-Path -LiteralPath ${q(v.path)})) { New-Item -Path ${q(v.path)} -Force -ErrorAction Stop | Out-Null }
New-ItemProperty -LiteralPath ${q(v.path)} -Name ${q(v.name)} -Value ${v.type === 'String' ? q(v.data) : v.data} -PropertyType ${v.type} -Force -ErrorAction Stop | Out-Null`).join('\n')}`;
  const remove = `$snap = Get-TweakRollbackSnapshot ${q(id)}
if (-not $snap) { Write-Output 'Sem snapshot salvo: este tweak nao esta aplicado.' } else {
${vals.map((v, i) => `  Restore-RegistryValueSnapshot -Path ${q(v.path)} -Name ${q(v.name)} -Snapshot $snap.V${i}`).join('\n')}
  Remove-TweakRollbackSnapshot ${q(id)}
}`;
  return { apply, remove };
}

// configuracao do plano de energia ativo (CA e bateria) com snapshot
function powerTweak(id, sub, setting, value) {
  const head = `$sub = ${q(sub)}; $set = ${q(setting)}`;
  const idx = `$o = (powercfg /query $scheme $sub $set) -join [Environment]::NewLine
$m = [regex]::Matches($o, '0x[0-9a-fA-F]{8}')
if ($m.Count -lt 2) { throw 'Configuracao nao disponivel neste plano de energia.' }`;
  const apply = `${head}
$scheme = Get-ActivePowerSchemeGuid
${idx}
if (-not (Get-TweakRollbackSnapshot ${q(id)})) { Set-TweakRollbackSnapshot ${q(id)} @{ Scheme = $scheme; Ac = [Convert]::ToInt32($m[$m.Count-2].Value, 16); Dc = [Convert]::ToInt32($m[$m.Count-1].Value, 16) } }
powercfg /setacvalueindex $scheme $sub $set ${value}
powercfg /setdcvalueindex $scheme $sub $set ${value}
powercfg /setactive $scheme`;
  const remove = `${head}
$snap = Get-TweakRollbackSnapshot ${q(id)}
if (-not $snap) { Write-Output 'Sem snapshot salvo: este tweak nao esta aplicado.' } else {
  powercfg /setacvalueindex ([string]$snap.Scheme) $sub $set ([int]$snap.Ac)
  powercfg /setdcvalueindex ([string]$snap.Scheme) $sub $set ([int]$snap.Dc)
  powercfg /setactive ([string]$snap.Scheme)
  Remove-TweakRollbackSnapshot ${q(id)}
}`;
  return { apply, remove };
}

const eee = (() => {
  const list = ['*EEE', 'EEELinkAdvertisement', 'GreenEthernet', 'EnableGreenEthernet', 'AdvancedEEE', 'EnableEEE', 'PowerSavingMode'].map(q).join(',');
  return {
    apply: `$kw = @(${list})
$saved = @()
foreach ($a in @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')) {
  foreach ($p in @(Get-NetAdapterAdvancedProperty -Name $a.Name -ErrorAction SilentlyContinue | Where-Object { $kw -contains $_.RegistryKeyword })) {
    $saved += @{ N = $a.Name; K = $p.RegistryKeyword; V = [string]$p.RegistryValue[0] }
  }
}
if ($saved.Count -eq 0) { Write-Output 'Nenhuma propriedade EEE/Green Ethernet neste adaptador: nada a fazer.' } else {
  if (-not (Get-TweakRollbackSnapshot '146')) { Set-TweakRollbackSnapshot '146' @{ Items = $saved } }
  foreach ($e in $saved) { Set-NetAdapterAdvancedProperty -Name $e.N -RegistryKeyword $e.K -RegistryValue 0 -ErrorAction Stop }
}`,
    remove: `$snap = Get-TweakRollbackSnapshot '146'
if (-not $snap) { Write-Output 'Sem snapshot salvo: este tweak nao esta aplicado.' } else {
  foreach ($e in @($snap.Items)) { Set-NetAdapterAdvancedProperty -Name ([string]$e.N) -RegistryKeyword ([string]$e.K) -RegistryValue ([string]$e.V) -ErrorAction Stop }
  Remove-TweakRollbackSnapshot '146'
}`,
  };
})();


// DNS do adaptador da rota padrao, com snapshot (se estava automatico/DHCP, a reversao volta a automatico)
function dnsTweak(id, servers) {
  const list = servers.map(q).join(',');
  return {
    apply: `$ifx = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Sort-Object RouteMetric | Select-Object -First 1).InterfaceIndex
if (-not $ifx) { throw 'Sem rota padrao: nao ha conexao ativa.' }
$a = Get-NetAdapter -InterfaceIndex $ifx
$static = [string](Get-ItemProperty -LiteralPath ('HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces\\' + $a.InterfaceGuid) -ErrorAction SilentlyContinue).NameServer
if (-not (Get-TweakRollbackSnapshot ${q(id)})) { Set-TweakRollbackSnapshot ${q(id)} @{ Alias = [string]$a.Name; Static = $static } }
Set-DnsClientServerAddress -InterfaceIndex $ifx -ServerAddresses (${list}) -ErrorAction Stop
Clear-DnsClientCache`,
    remove: `$snap = Get-TweakRollbackSnapshot ${q(id)}
if (-not $snap) { Write-Output 'Sem snapshot salvo: este tweak nao esta aplicado.' } else {
  $alias = [string]$snap.Alias
  if ([string]::IsNullOrWhiteSpace([string]$snap.Static)) { Set-DnsClientServerAddress -InterfaceAlias $alias -ResetServerAddresses -ErrorAction Stop }
  else { Set-DnsClientServerAddress -InterfaceAlias $alias -ServerAddresses @(([string]$snap.Static) -split '[ ,]+' | Where-Object { $_ }) -ErrorAction Stop }
  Clear-DnsClientCache
  Remove-TweakRollbackSnapshot ${q(id)}
}`,
  };
}

// ---------- tweaks novos ----------
const HKCU = 'HKCU:\\Software\\Microsoft';
const DG = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard';
const win = {
  apply: `$k = 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences'; $n = 'DirectXUserGlobalSettings'
if (-not (Get-TweakRollbackSnapshot '141')) { Set-TweakRollbackSnapshot '141' @{ V = Get-RegistryValueSnapshot -Path $k -Name $n } }
if (-not (Test-Path -LiteralPath $k)) { New-Item -Path $k -Force -ErrorAction Stop | Out-Null }
$cur = [string](Get-ItemProperty -LiteralPath $k -ErrorAction SilentlyContinue).$n
$parts = @($cur -split ';' | Where-Object { $_ -and $_ -notmatch '^SwapEffectUpgradeEnable=' })
$parts += 'SwapEffectUpgradeEnable=1'
New-ItemProperty -LiteralPath $k -Name $n -Value (($parts -join ';') + ';') -PropertyType String -Force -ErrorAction Stop | Out-Null`,
  remove: `$snap = Get-TweakRollbackSnapshot '141'
if (-not $snap) { Write-Output 'Sem snapshot salvo: este tweak nao esta aplicado.' } else {
  Restore-RegistryValueSnapshot -Path 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences' -Name 'DirectXUserGlobalSettings' -Snapshot $snap.V
  Remove-TweakRollbackSnapshot '141'
}`,
};

const NEW_TWEAKS = [
  { id: '140', cat: 'Otimizacao', nome: 'Ativar Modo de Jogo', desc: 'Liga o Modo de Jogo do Windows (AutoGameModeEnabled / AllowAutoGameMode)',
    ...regTweak('140', [{ path: `${HKCU}\\GameBar`, name: 'AutoGameModeEnabled', type: 'DWord', data: 1 }, { path: `${HKCU}\\GameBar`, name: 'AllowAutoGameMode', type: 'DWord', data: 1 }]),
    risk: 'BAIXO RISCO', riskMsg: 'Só liga um recurso nativo: o Windows reduz tarefas de segundo plano e atualizações de driver enquanto um jogo está em foco.',
    benefit: 'Menos interrupções do Windows durante o jogo. Ganho pequeno, mas gratuito e seguro.', evidence: 'real' },
  { id: '141', cat: 'Otimizacao', nome: 'Otimizações para jogos em janela', desc: 'SwapEffectUpgradeEnable=1: usa o modo de apresentação moderno em jogos DX10/11 em janela',
    ...win, risk: 'BAIXO RISCO', riskMsg: 'Preserva as outras preferências gráficas já gravadas e só acrescenta uma opção. Alguns jogos antigos podem exibir artefatos em janela.',
    benefit: 'Reduz latência e melhora VRR em jogos em janela ou tela cheia sem bordas.', evidence: 'real' },
  { id: '142', cat: 'Otimizacao', nome: 'Desativar VBS / Integridade de Memória', desc: 'Desliga a virtualização de segurança (VBS) e o HVCI no registro; requer reiniciar',
    ...regTweak('142', [{ path: `${DG}\\Scenarios\\HypervisorEnforcedCodeIntegrity`, name: 'Enabled', type: 'DWord', data: 0 }, { path: DG, name: 'EnableVirtualizationBasedSecurity', type: 'DWord', data: 0 }]),
    risk: 'ALTO RISCO', riskMsg: 'Reduz a proteção do kernel contra drivers maliciosos e exploits. Só faça em PC de jogos sem dados sensíveis e com drivers de fontes confiáveis. Requer reiniciar.',
    benefit: 'Pode recuperar desempenho em alguns jogos; o ganho varia por PC e por jogo, então meça com o Benchmark antes e depois. No Windows 11 recente ele já pode estar desligado.', evidence: 'real' },
  { id: '143', cat: 'Rede', nome: 'Delivery Optimization sem upload P2P', desc: 'DODownloadMode=0: atualizações só via HTTP, sem enviar dados a outros PCs',
    ...regTweak('143', [{ path: 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization', name: 'DODownloadMode', type: 'DWord', data: 0 }]),
    risk: 'BAIXO RISCO', riskMsg: 'As atualizações continuam sendo baixadas normalmente da Microsoft; só deixa de compartilhar partes delas com outros PCs.',
    benefit: 'Impede o Windows de usar sua banda de upload e disco em segundo plano (ajuda a evitar picos de ping).', evidence: 'real' },
  { id: '144', cat: 'Otimizacao', nome: 'Desativar suspensão seletiva de USB', desc: 'Impede o Windows de pôr portas USB em economia de energia (mouse/teclado acordam sem atraso)',
    ...powerTweak('144', '2a737441-1930-4402-8d77-b2bebba308a3', '48e6b7a6-50f5-4782-a5d4-53bb8f07e226', 0),
    risk: 'BAIXO RISCO', riskMsg: 'Em notebooks pode gastar um pouco mais de bateria. Em desktops não há desvantagem relevante.', benefit: 'Evita atraso ao mexer em periféricos USB depois de um período parado.', evidence: 'real' },
  { id: '145', cat: 'Otimizacao', nome: 'Desativar ASPM do PCIe', desc: 'Link State Power Management = Desligado: GPU e NVMe não entram em economia de energia do barramento',
    ...powerTweak('145', '501a4d13-42af-4429-9fd1-a8218c268e20', 'ee12f906-d277-404b-b6da-e5fa1a576df5', 0),
    risk: 'MODERADO', riskMsg: 'Aumenta um pouco o consumo ocioso. Em notebooks reduz a autonomia; em desktops o efeito é pequeno.', benefit: 'Evita micro-atrasos da GPU e do SSD ao sair da economia de energia do PCIe.', evidence: 'small' },
  { id: '146', cat: 'Rede', nome: 'Desativar Energy-Efficient Ethernet', desc: 'Desliga EEE/Green Ethernet nos adaptadores ativos (reconecta a placa por alguns segundos)',
    ...eee, risk: 'BAIXO RISCO', riskMsg: 'A placa de rede reinicia ao aplicar (queda curta de conexão). O consumo da placa sobe levemente.',
    benefit: 'Remove microcortes e picos de ping causados pela placa entrar e sair do modo de economia.', evidence: 'real' },
  { id: '147', cat: 'Rede', nome: 'DNS Cloudflare (1.1.1.1)', desc: 'Usa 1.1.1.1 e 1.0.0.1 como DNS do adaptador de rede ativo',
    ...dnsTweak('147', ['1.1.1.1', '1.0.0.1']), risk: 'BAIXO RISCO', riskMsg: 'Só troca os servidores DNS do adaptador ativo; a reversão volta ao DNS anterior (ou ao automático). Redes corporativas com nomes internos podem deixar de resolver.',
    benefit: 'Resolução de nomes mais rápida quando o DNS do roteador é lento (o Diagnóstico mede isso). Não altera o ping dentro do jogo.', evidence: 'small' },
  { id: '148', cat: 'Rede', nome: 'DNS Google (8.8.8.8)', desc: 'Usa 8.8.8.8 e 8.8.4.4 como DNS do adaptador de rede ativo',
    ...dnsTweak('148', ['8.8.8.8', '8.8.4.4']), risk: 'BAIXO RISCO', riskMsg: 'Só troca os servidores DNS do adaptador ativo; a reversão volta ao DNS anterior (ou ao automático). Redes corporativas com nomes internos podem deixar de resolver.',
    benefit: 'Alternativa ao Cloudflare: resolução de nomes mais rápida quando o DNS do roteador é lento.', evidence: 'small' },
  { id: '149', cat: 'Otimizacao', nome: 'Fechamento rápido de apps e do Windows', desc: 'AutoEndTasks, HungAppTimeout, WaitToKillAppTimeout e WaitToKillServiceTimeout menores: desligar e fechar apps travados fica mais rápido',
    ...regTweak('149', [{ path: 'HKCU:\\Control Panel\\Desktop', name: 'AutoEndTasks', type: 'String', data: '1' }, { path: 'HKCU:\\Control Panel\\Desktop', name: 'HungAppTimeout', type: 'String', data: '4000' }, { path: 'HKCU:\\Control Panel\\Desktop', name: 'WaitToKillAppTimeout', type: 'String', data: '5000' }, { path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control', name: 'WaitToKillServiceTimeout', type: 'String', data: '2000' }]),
    risk: 'MODERADO', riskMsg: 'Ao desligar, apps abertos são fechados sem perguntar (AutoEndTasks): trabalho não salvo pode ser perdido. Apps lentos para responder também são encerrados mais cedo.',
    benefit: 'Desligar e reiniciar mais rápido. Não aumenta FPS.', evidence: 'small' },
  { id: '150', cat: 'Otimizacao', nome: 'Dicas do mouse instantâneas (MouseHoverTime=0)', desc: 'Zera o tempo de espera do mouse parado sobre um item (tooltips e destaques aparecem na hora)',
    ...regTweak('150', [{ path: 'HKCU:\\Control Panel\\Mouse', name: 'MouseHoverTime', type: 'String', data: '0' }]),
    risk: 'BAIXO RISCO', riskMsg: 'Só muda a interface: dicas e destaques passam a aparecer imediatamente, o que pode parecer agitado.', benefit: 'Ajuste visual da interface. Não afeta jogos nem entrada de mouse dentro deles.', evidence: 'none' },
  { id: '151', cat: 'Otimizacao', nome: 'Desativar MPO (DisableMultiplaneOverlay)', desc: 'Variante por driver gráfico para desligar Multiplane Overlay (além do OverlayTestMode do tweak 12); requer reiniciar',
    ...regTweak('151', [{ path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers', name: 'DisableMultiplaneOverlay', type: 'DWord', data: 1 }]),
    risk: 'BAIXO RISCO', riskMsg: 'Desliga um recurso de composição de vídeo. Pode aumentar levemente o uso de GPU em vídeo/janelas. Reversível.', benefit: 'Resolve flicker e travadas com alguns drivers e monitores de alta taxa. O efeito depende do driver: meça no Antes e depois (em Desempenho).', evidence: 'small' },
];


// ---------- acentos (gerado por tools/add-accents.py) ----------
const ACCENTS = {"Maxima": "Máxima", "maxima": "máxima", "Otimizacao": "Otimização", "otimizacao": "otimização", "Otimizacoes": "Otimizações", "otimizacoes": "otimizações", "Configuracao": "Configuração", "configuracao": "configuração", "Nucleos": "Núcleos", "nucleos": "núcleos", "nucleo": "núcleo", "Servico": "Serviço", "servico": "serviço", "Servicos": "Serviços", "servicos": "serviços", "Politicas": "Políticas", "politicas": "políticas", "Politica": "Política", "Memoria": "Memória", "memoria": "memória", "Seguranca": "Segurança", "seguranca": "segurança", "Atualizacao": "Atualização", "atualizacao": "atualização", "Atualizacoes": "Atualizações", "atualizacoes": "atualizações", "Notificacoes": "Notificações", "notificacoes": "notificações", "Notificacao": "Notificação", "Conexao": "Conexão", "conexao": "conexão", "Conexoes": "Conexões", "conexoes": "conexões", "Aplicacoes": "Aplicações", "aplicacoes": "aplicações", "Execucao": "Execução", "execucao": "execução", "Inicializacao": "Inicialização", "inicializacao": "inicialização", "Descricao": "Descrição", "Informacoes": "Informações", "Interferencias": "Interferências", "interferencias": "interferências", "Latencia": "Latência", "latencia": "latência", "Aceleracao": "Aceleração", "aceleracao": "aceleração", "Animacoes": "Animações", "animacoes": "animações", "Transparencia": "Transparência", "transparencia": "transparência", "Pagina": "Página", "pagina": "página", "Paginacao": "Paginação", "paginacao": "paginação", "Hibernacao": "Hibernação", "hibernacao": "hibernação", "Localizacao": "Localização", "localizacao": "localização", "Historico": "Histórico", "historico": "histórico", "Diagnostico": "Diagnóstico", "diagnostico": "diagnóstico", "Automatico": "Automático", "automatico": "automático", "Automaticos": "Automáticos", "automaticos": "automáticos", "Rapido": "Rápido", "rapido": "rápido", "Basico": "Básico", "Ultima": "Última", "ultima": "última", "Unico": "Único", "Util": "Útil", "util": "útil", "Nao": "Não", "nao": "não", "Voce": "Você", "voce": "você", "Mitigacoes": "Mitigações", "mitigacoes": "mitigações", "Protecao": "Proteção", "protecao": "proteção", "Reducao": "Redução", "reducao": "redução", "Opcao": "Opção", "opcao": "opção", "Opcoes": "Opções", "opcoes": "opções", "Sessao": "Sessão", "sessao": "sessão", "Versao": "Versão", "versao": "versão", "Funcao": "Função", "funcao": "função", "Funcoes": "Funções", "funcoes": "funções", "Operacao": "Operação", "operacoes": "operações", "Padrao": "Padrão", "padrao": "padrão", "Area": "Área", "area": "área", "Sincronizacao": "Sincronização", "sincronizacao": "sincronização", "Gravacao": "Gravação", "gravacao": "gravação", "Reversao": "Reversão", "reversao": "reversão", "Possivel": "Possível", "possivel": "possível", "Disponivel": "Disponível", "disponivel": "disponível", "Disponiveis": "Disponíveis", "disponiveis": "disponíveis", "Compativel": "Compatível", "compativel": "compatível", "Dinamico": "Dinâmico", "dinamico": "dinâmico", "Tecnicas": "Técnicas", "tecnicas": "técnicas", "Tecnico": "Técnico", "Basica": "Básica", "Fisico": "Físico", "fisico": "físico", "fisica": "física", "Relatorio": "Relatório", "relatorios": "relatórios", "Relatorios": "Relatórios", "Temporarios": "Temporários", "temporarios": "temporários", "Temporario": "Temporário", "Residuos": "Resíduos", "residuos": "resíduos", "Diretorio": "Diretório", "Usuario": "Usuário", "usuario": "usuário", "Usuarios": "Usuários", "Perifericos": "Periféricos", "Parametros": "Parâmetros", "parametros": "parâmetros", "Parametro": "Parâmetro", "Variaveis": "Variáveis", "Numero": "Número", "numero": "número", "Codigo": "Código", "codigo": "código", "Excecao": "Exceção", "Sugestoes": "Sugestões", "sugestoes": "sugestões", "Pre-instalados": "Pré-instalados", "Pre-instalado": "Pré-instalado", "Mantem": "Mantém", "mantem": "mantém", "Recepcao": "Recepção", "recepcao": "recepção", "Indexacao": "Indexação", "indexacao": "indexação", "Desfragmentacao": "Desfragmentação", "desfragmentacao": "desfragmentação", "Acoes": "Ações", "acoes": "ações", "Limitacoes": "Limitações", "limitacoes": "limitações", "Transmissao": "Transmissão", "transmissao": "transmissão", "Alteracoes": "Alterações", "alteracoes": "alterações", "Verificacao": "Verificação", "Integracao": "Integração", "Recuperacao": "Recuperação", "Resolucao": "Resolução", "Rotacao": "Rotação", "Aplicacao": "Aplicação", "aplicacao": "aplicação", "Instalacao": "Instalação", "instalacao": "instalação", "Desinstalacao": "Desinstalação", "Visualizacao": "Visualização"};
const ACCENT_RE = new RegExp('\\b(' + Object.keys(ACCENTS).join('|') + ')\\b', 'g');
const accent = t => (typeof t === 'string' ? t.replace(ACCENT_RE, w => ACCENTS[w]) : t);
// ---------- fim dos acentos ----------

// ---------- aplicacao ----------
function apply({ tweaks, profiles }) {
  const byId = new Map(tweaks.map(t => [t.id, t]));
  const ev = {};
  for (const [lvl, ids] of Object.entries(EVIDENCE)) ids.forEach(id => (ev[id] = lvl));

  // reversoes do original que deixavam o sistema pior do que antes
  const fix = (id, patch) => Object.assign(byId.get(id), patch);
  fix('17', { remove: 'netsh int tcp set global autotuninglevel=normal\nnetsh int tcp set global chimney=disabled' });
  fix('46', { remove: 'netsh int tcp set global autotuninglevel=normal\nnetsh int tcp set global chimney=disabled' });
  fix('80', {
    nome: 'MTU 1500 (só se a rede suportar)',
    desc: 'Força MTU 1500 nos adaptadores ativos, mas só depois de confirmar que a rede deixa passar pacotes de 1500 bytes',
    riskMsg: 'Forçar 1500 em rede que exige menos (PPPoE, VPN: 1492, 1480…) causa perda de pacotes e páginas abrindo pela metade. Este tweak agora mede antes e recusa se não passar; para o valor ideal use Avançado › MTU.',
    apply: `$saved = @()
foreach ($a in @(Get-NetAdapter | Where-Object Status -eq 'Up')) { $saved += @{ N = $a.Name; Mtu = [int](Get-NetIPInterface -InterfaceAlias $a.Name -AddressFamily IPv4).NlMtu } }
$ping = (& ping.exe -n 1 -w 1500 -f -l 1472 1.1.1.1) -join ' '
if ($ping -match '(?i)fragment' -or $ping -notmatch '(?i)(tempo|time)\\s*[=<]') { throw 'MTU 1500 nao passa na sua rede (pacotes fragmentariam). Use Avancado > MTU para medir o valor correto.' }
if (-not (Get-TweakRollbackSnapshot '80')) { Set-TweakRollbackSnapshot '80' @{ Items = $saved } }
foreach ($e in $saved) { netsh interface ipv4 set subinterface $e.N mtu=1500 store=persistent }`,
    remove: `$snap = Get-TweakRollbackSnapshot '80'
if (-not $snap) { Write-Output 'Sem snapshot salvo: este tweak nao esta aplicado.' } else {
  foreach ($e in @($snap.Items)) { netsh interface ipv4 set subinterface ([string]$e.N) mtu=([int]$e.Mtu) store=persistent }
  Remove-TweakRollbackSnapshot '80'
}`,
  });
  // UAC: restaura o padrao real do Windows (5) e guarda snapshot
  Object.assign(byId.get('110'), regTweak('110', [{ path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', name: 'ConsentPromptBehaviorAdmin', type: 'DWord', data: 0 }]));

  // #04: a reversao do original esquecia o ValueMax gravado no core parking (padrao do Windows: 100)
  byId.get('04').remove += `\nreg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerSettings\\54533251-82be-4824-96c1-47b60b740d00\\0cc5b647-c1df-4637-891a-dec35c318583" /v "ValueMax" /t REG_DWORD /d 100 /f 2>$null | Out-Null`;
  // #105: "*HP*" casava com qualquer app com "hp" no nome; agora so pacotes dos proprios fabricantes
  byId.get('105').apply = ['DellInc.*', 'AD2F1837.*', 'E046963F.*', 'B9ECED6F.*'].map(n => `Get-AppxPackage ${q(n)} -EA SilentlyContinue | Remove-AppxPackage -EA SilentlyContinue`).join('\n');

  // o original guardava o valor "anterior" a cada aplicacao: reaplicar perdia o verdadeiro original
  for (const t of tweaks) if (!/Get-TweakRollbackSnapshot/.test(t.apply)) t.apply = t.apply.replace(/Set-TweakRollbackSnapshot(?= ["'])/g, 'Save-OriginalSnapshot');

  // #114: o original gravava a propriedade na CLASSE WMI (e nao no objeto) e sempre falhava. Agora muda a instancia,
  // confere, e da para desfazer: o valor PagingFiles anterior e guardado (Add-ExtraCapture)
  fix('114', {
    apply: `$cs = Get-CimInstance Win32_ComputerSystem -ErrorAction Stop
if ($cs.AutomaticManagedPagefile) { Write-Output 'A memoria virtual ja e gerenciada pelo Windows: nada a mudar.' } else {
  Set-CimInstance -InputObject $cs -Property @{ AutomaticManagedPagefile = $true } -ErrorAction Stop
  if (-not (Get-CimInstance Win32_ComputerSystem).AutomaticManagedPagefile) { throw 'O Windows nao aceitou a mudanca.' }
  Write-Output 'Feito. Vale depois de reiniciar o PC.'
}`,
    remove: `if (-not (Get-TweakRollbackSnapshot 'auto:114')) { throw 'Sem valor guardado para devolver: ajuste a memoria virtual em Propriedades do Sistema, Desempenho, Avancado.' }
Write-Output 'Devolvendo a configuracao anterior da memoria virtual; vale depois de reiniciar o PC.'`,
    riskMsg: 'O Windows passa a escolher o tamanho do arquivo de paginação; o valor manual que você tinha fica guardado. Só vale depois de reiniciar.',
  });

  // #06 e #42 ("Sem Suporte" num PC real): o original criava uma copia do plano (com codigo novo) e depois ativava o
  // codigo do modelo, que nem todo PC aceita; cada aplicacao ainda deixava outra copia para tras
  const ULTIMATE = 'a1c4e5b0-6d15-4c06-9a11-000000000006';   // codigo fixo da nossa copia
  fix('06', {
    apply: `Save-OriginalSnapshot "06" @{
    ActivePowerScheme  = Get-ActivePowerSchemeGuid
    PowerThrottlingOff = Get-RegistryValueSnapshot -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" -Name "PowerThrottlingOff"
}
$ours = '${ULTIMATE}'
$had = (powercfg /list | Out-String) -match $ours
try {
    if (-not $had) { powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61 $ours | Out-Null }
    powercfg -setactive $ours | Out-Null
} catch {
    if (-not $had) { try { powercfg -delete $ours | Out-Null } catch {} }
    throw 'Este PC nao aceita o plano Desempenho Maximo (comum em notebooks). Nada foi mudado.'
}
reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" /v "PowerThrottlingOff" /t REG_DWORD /d 1 /f 2>$null | Out-Null`,
    remove: `${byId.get('06').remove}\ntry { powercfg -delete ${ULTIMATE} 2>$null | Out-Null } catch {}`,
  });
  fix('42', {
    apply: byId.get('42').apply.replace(/powercfg -duplicatescheme 8c5e7fda[^\n]*\n\s*powercfg -setactive 8c5e7fda[^\n]*/, `try {
          if (-not ((powercfg /list | Out-String) -match '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c')) { powercfg -duplicatescheme 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c | Out-Null }
          powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c | Out-Null
      } catch { throw 'Este PC nao aceita o plano Alto Desempenho (comum em notebooks). Nada foi mudado.' }`),
  });
  // #130 ("Acesso negado" no mesmo PC): o Windows 11 recente protege o botao dos Widgets, e a falha pulava a Busca.
  // Chat e Busca vao primeiro; se o botao for bloqueado, os Widgets saem pela politica do Windows (a mesma do #35)
  const ADV = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced', SEARCH = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Search';
  fix('130', {
    apply: `reg add "${ADV}" /v "TaskbarMn" /t REG_DWORD /d 0 /f 2>$null | Out-Null
reg add "${SEARCH}" /v "SearchboxTaskbarMode" /t REG_DWORD /d 0 /f 2>$null | Out-Null
try { reg add "${ADV}" /v "TaskbarDa" /t REG_DWORD /d 0 /f 2>$null | Out-Null }
catch {
    reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Dsh" /v "AllowNewsAndInterests" /t REG_DWORD /d 0 /f 2>$null | Out-Null
    Write-Output 'O Windows nao deixa esconder so o botao dos Widgets: eles foram desativados pela politica do Windows.'
}`,
    remove: `reg add "${ADV}" /v "TaskbarMn" /t REG_DWORD /d 1 /f 2>$null | Out-Null
reg add "${SEARCH}" /v "SearchboxTaskbarMode" /t REG_DWORD /d 1 /f 2>$null | Out-Null
try { reg add "${ADV}" /v "TaskbarDa" /t REG_DWORD /d 1 /f 2>$null | Out-Null } catch { Write-Output 'O Windows nao deixa mudar o botao dos Widgets por aqui.' }`,
  });

  // evidencia + notas
  for (const t of tweaks) {
    for (const k of ['nome', 'desc', 'riskMsg', 'benefit']) t[k] = accent(t[k]);
    t.evidence = ev[t.id] || t.evidence || 'real';
    t.evidenceNote = EVIDENCE_NOTE[t.evidence] || '';
    if (t.evidence === 'harmful' && t.risk !== 'ALTO RISCO') t.risk = 'ALTO RISCO';
  }

  // novos tweaks
  for (const n of NEW_TWEAKS) { tweaks.push({ ...n, evidenceNote: EVIDENCE_NOTE[n.evidence] || '' }); }

  // nomes, categorias e repetidos revisados
  const catOf = {};
  for (const [cat, ids] of Object.entries(CATS)) ids.split(' ').forEach(id => (catOf[id] = cat));
  for (const t of tweaks) {
    const [nome, desc] = NAMES[t.id] || [];
    if (nome) t.nome = nome;
    if (desc) t.desc = desc;
    Object.assign(t, TEXTS[t.id]);
    t.cat = catOf[t.id];
    if (DUP[t.id]) t.dup = DUP[t.id];
  }

  // perfis: nada de placebo/perigoso; itens de troca de conforto so manualmente
  const drop = new Set([...EVIDENCE.none, ...EVIDENCE.harmful, ...MANUAL_ONLY]);
  const out = {};
  for (const [name, ids] of Object.entries(profiles)) out[name] = [...new Set(ids.map(id => SAME[id] || id))].filter(id => !DUP[id]).filter(id => name === 'Leve' ? !EVIDENCE.none.includes(id) && !EVIDENCE.harmful.includes(id) : !drop.has(id));
  const add = (name, ids) => ids.forEach(id => !out[name].includes(id) && out[name].push(id));
  add('Leve', ['140']); add('Agressivo', ['140', '141', '143']);
  add('E-sport', ['140', '141', '143', '144', '146']); add('Competitivo', ['140', '141', '143', '144', '145', '146']);
  for (const k of Object.keys(out)) out[k].sort((a, b) => a - b);
  return { tweaks, profiles: out };
}

module.exports = { apply, EVIDENCE, NEW_TWEAKS, regTweak, powerTweak };
