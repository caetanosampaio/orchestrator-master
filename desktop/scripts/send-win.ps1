# "Enviar": leva o código desta pasta para o FORGE normal e reinicia o FORGE DEV na mesma versão, sem perder os dados do DEV.
#   1) monta UM pacote (desktop\release\win-unpacked) e o verifica subindo-o com um banco temporário. Se falhar, nada é tocado;
#   2) pede confirmação; depois, em segundo plano (sobrevive ao fechamento do FORGE DEV, que encerra os terminais dele):
#   3) fecha o FORGE normal e o FORGE DEV (só de forma graciosa; se algum não fechar, desiste sem alterar nada);
#   4) instala o pacote nos dois (cópia ao lado + troca de pasta; a versão anterior fica em "<pasta>.prev");
#   5) só na primeira vez (-CopiarMeusDados): copia os dados do normal para o DEV (desktop\scripts\copy-data-to-dev.cjs), por último
#      porque é o único passo difícil de desfazer; e reabre o FORGE DEV.
# Os terminais voltam sozinhos pela restauração automática do workspace; missões em andamento esperam o "Retomar" (nunca é automático).
# Uso (PowerShell, na pasta desktop):  npm run enviar [-- -CopiarMeusDados] [-- -SoConstruir]
param(
  [switch]$CopiarMeusDados,  # primeira vez: copia os dados do FORGE normal para o FORGE DEV
  [switch]$SubstituirDadosDoDev, # com -CopiarMeusDados: se o DEV já tem dados, guarda a pasta dele de lado (renomeia) e copia
  [switch]$SoConstruir,      # monta e verifica o pacote, sem instalar nem fechar nada
  [switch]$Pull,             # git pull --ff-only antes de montar (por padrão usa o código desta pasta como está)
  [switch]$Sim,              # sem confirmação
  [string]$NormalDir = (Join-Path $env:LOCALAPPDATA 'Programs\FORGE'),
  [string]$DevDir = (Join-Path $env:LOCALAPPDATA 'Programs\FORGE DEV'),
  [string]$AppData = $env:APPDATA,
  [string]$Envio = '', # interno: o que mandar ao GitHub depois de instalar
  [switch]$Destacado, [string]$Log = ''   # internos: a etapa 3 a 5 roda destacada
)
$ErrorActionPreference = 'Stop'
$Desktop = Split-Path -Parent $PSScriptRoot
$Repo = Split-Path -Parent $Desktop
$Src = Join-Path $Desktop 'release\win-unpacked'
$DevExe = 'FORGE DEV.exe'
Add-Type -AssemblyName System.Windows.Forms

function Write-Passo([string]$m) {
  $l = "$(Get-Date -Format 'HH:mm:ss') $m"
  Write-Host $l
  if ($script:Log) { try { Add-Content -LiteralPath $script:Log -Value $l -Encoding UTF8 } catch { } }
}
function Show-Aviso([string]$t, [string]$botoes = 'OK') {
  [System.Windows.Forms.MessageBox]::Show($t, 'FORGE: enviar', $botoes) | Out-String
}
# Processos cujo executável está dentro de $dir (o caminho termina em \ para "FORGE" não casar com "FORGE DEV").
function Get-Dentro([string]$dir) {
  $pre = "$dir\"
  Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($pre, [StringComparison]::OrdinalIgnoreCase) } |
    ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }
}
# PID vivo que segura a trava do servidor naquela pasta de dados (ou $null).
function Get-DonoDaTrava([string]$dataDir) {
  try {
    $pid1 = [int](Get-Content -LiteralPath (Join-Path $dataDir 'server.lock') -Raw | ConvertFrom-Json).pid
    if ($pid1 -gt 0 -and (Get-Process -Id $pid1 -ErrorAction SilentlyContinue)) { return $pid1 }
  } catch { }
  return $null
}
function Wait-Ate([scriptblock]$cond, [int]$seg) {
  $fim = (Get-Date).AddSeconds($seg)
  while ((Get-Date) -lt $fim) { if (& $cond) { return $true }; Start-Sleep -Milliseconds 700 }
  return [bool](& $cond)
}
function Close-Gracioso([string]$dir, [string]$nome, [int]$seg) {
  if (-not (Get-Dentro $dir)) { return $false }
  Write-Passo "Fechando o $nome (os terminais dele serão encerrados; voltam pela restauração)..."
  Get-Dentro $dir | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [void]$_.CloseMainWindow() }
  if (-not (Wait-Ate { -not (Get-Dentro $dir) } $seg)) { throw "O $nome não fechou sozinho em $seg s. Feche-o e rode de novo (nada foi alterado)." }
  return $true
}
# Copia ao lado e troca por renomeação: uma falha no meio deixa a versão atual intacta; a anterior fica em "<pasta>.prev".
function Install-Pasta([string]$from, [string]$to, [string]$exeFinal) {
  $new = "$to.new"; $prev = "$to.prev"
  if (Test-Path $new) { Remove-Item -Recurse -Force $new }
  robocopy $from $new /MIR /NFL /NDL /NJH /NJS /NP /R:2 /W:2 | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy falhou (código $LASTEXITCODE) ao copiar para $new" }
  if ($exeFinal -ne 'FORGE.exe') { Rename-Item -LiteralPath (Join-Path $new 'FORGE.exe') -NewName $exeFinal }
  if (-not (Test-Path (Join-Path $new $exeFinal))) { throw "A cópia em $new ficou sem $exeFinal" }
  $tinha = Test-Path $to
  if ($tinha) {
    if (Test-Path $prev) { Remove-Item -Recurse -Force $prev }
    Rename-Item -LiteralPath $to -NewName (Split-Path $prev -Leaf)
  }
  try { Rename-Item -LiteralPath $new -NewName (Split-Path $to -Leaf) }
  catch { if ($tinha) { Rename-Item -LiteralPath $prev -NewName (Split-Path $to -Leaf) }; throw }
}

# Processo criado pelo WMI (fora da árvore do FORGE) e sem janela: o terminal da atualização não pode aparecer, senão a pessoa o fecha.
function Start-Oculto([string]$cmd, [string]$cwd) {
  $si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
  Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; CurrentDirectory = $cwd; ProcessStartupInformation = $si }
}
# Abre o app como um duplo clique (pelo Explorer): sem ligação com o console deste script, então fechar um terminal não fecha o FORGE.
# Sem argumentos: o nome "FORGE DEV.exe" já o torna o DEV.
function Open-App([string]$exe) { Start-Process -FilePath (Join-Path $env:WINDIR 'explorer.exe') -ArgumentList "`"$exe`"" }
# git sem perguntar nada (a etapa roda escondida: um pedido de senha ficaria esperando para sempre). Devolve { ok, linhas }.
function Invoke-Git([string[]]$a) {
  $antes = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $env:GIT_TERMINAL_PROMPT = '0'; $env:GCM_INTERACTIVE = 'never'
  try { $o = @(& git -C $Repo @a 2>&1 | ForEach-Object { [string]$_ }); return @{ ok = ($LASTEXITCODE -eq 0); linhas = $o } }
  catch { return @{ ok = $false; linhas = @($_.Exception.Message) } }
  finally { $ErrorActionPreference = $antes }
}
# O botão Atualizar sobe o número da versão: registra num commit SÓ esses arquivos, e só se a única mudança neles for a linha "version".
function Save-Versao {
  $arqs = 'package.json', 'desktop/package.json', 'package-lock.json', 'desktop/package-lock.json'
  $d = Invoke-Git (@('-c', 'core.safecrlf=false', 'diff', '--no-color', '--no-ext-diff', '-U0', 'HEAD', '--') + $arqs)
  if (-not $d.ok) { return }
  $mud = @($d.linhas | Where-Object { $_ -match '^[+-]' -and $_ -notmatch '^(\+\+\+|---) ' })
  if (-not $mud) { return }
  if ($mud | Where-Object { $_ -notmatch '^[+-]\s*"version"\s*:\s*"\d+\.\d+\.\d+",?\s*$' }) { Write-Passo 'AVISO: os package.json têm outras mudanças além da versão; nada foi commitado.'; return }
  $v = (Get-Content -LiteralPath (Join-Path $Repo 'package.json') -Raw | ConvertFrom-Json).version
  $alterados = @((Invoke-Git (@('diff', '--name-only', 'HEAD', '--') + $arqs)).linhas | Where-Object { $arqs -contains $_ })
  if (-not $alterados) { return } # sem caminhos, o commit levaria tudo o que está no stage
  $r = Invoke-Git (@('commit', '-q', '-m', "chore: versão $v", '--') + $alterados)
  if ($r.ok) { Write-Passo "Versão $v registrada no Git." } else { Write-Passo "AVISO: não foi possível registrar a versão no Git: $($r.linhas | Select-Object -Last 1)" }
}
# O que enviar ao GitHub, fixado ANTES de montar (commits feitos durante a montagem ficam de fora): há commit de versão ainda não
# enviado? Devolve "<sha>|<remoto>|<branch>" ou ''.
function Get-Envio {
  $u = Invoke-Git @('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}')
  $h = Invoke-Git @('rev-parse', 'HEAD')
  if (-not ($u.ok -and $h.ok)) { return '' }
  $pend = Invoke-Git @('log', '--format=%s', '@{u}..HEAD')
  if (-not ($pend.ok -and ($pend.linhas | Where-Object { $_ -match '^chore: vers\S+ \d+\.\d+\.\d+$' }))) { return '' }
  $remoto, $branch = ([string]$u.linhas[0]) -split '/', 2
  return "$($h.linhas[0])|$remoto|$branch"
}
# Depois de instalar: envia exatamente o commit que foi montado, sem forçar (leva junto os anteriores a ele).
function Send-Versao([string]$envio) {
  if ($envio -notmatch '^([0-9a-f]{40})\|([^|]+)\|([^|]+)$') { return }
  $sha, $remoto, $branch = $Matches[1], $Matches[2], $Matches[3]
  $r = Invoke-Git @('-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=30', 'push', '--quiet', $remoto, "${sha}:refs/heads/$branch")
  if ($r.ok) { Write-Passo "Versão enviada ao GitHub ($remoto/$branch)." }
  else {
    $motivo = @($r.linhas | Where-Object { $_ -match 'rejected|error|fatal' })[0]
    Write-Passo "AVISO: a atualização valeu, mas o envio ao GitHub não saiu: $motivo"
  }
}

# ---------- 1) montar e verificar o pacote (nada instalado é tocado) ----------
if (-not $Destacado) {
  if (-not $AppData) { throw 'APPDATA não definido.' }
  # Um FORGE rodando do código (FORGE TESTE ou o DEV antigo, de antes do `enviar`) usa desktop\stage, que o build apaga, e pode segurar a pasta de dados do DEV.
  foreach ($d in (Join-Path $Desktop 'stage'), (Join-Path $Desktop 'node_modules\electron')) {
    if (Get-Dentro $d) { throw 'Há um FORGE rodando do código desta pasta (FORGE TESTE ou o DEV antigo). Feche-o e rode de novo; nada foi alterado.' }
  }
  $dono = Get-DonoDaTrava (Join-Path $AppData 'FORGE DEV\data')
  if ($dono -and -not (Get-Dentro $DevDir | Where-Object { $_.Id -eq $dono })) { throw "A pasta de dados do FORGE DEV está em uso por outro processo (pid $dono, fora de $DevDir). Feche-o e rode de novo; nada foi alterado." }
  if ($Pull) { Push-Location $Repo; try { git pull --ff-only; if ($LASTEXITCODE -ne 0) { throw 'git pull falhou' } } finally { Pop-Location } }
  if (-not $SoConstruir) { Save-Versao; $Envio = Get-Envio } # antes de montar: o pacote registra o commit já com a versão
  Write-Passo 'Montando o pacote com o código desta pasta (alguns minutos; o FORGE normal e o FORGE DEV seguem como estão)...'
  Push-Location $Desktop
  try { npm run dir; if ($LASTEXITCODE -ne 0) { throw 'npm run dir falhou' } } finally { Pop-Location }
  if (-not (Test-Path (Join-Path $Src 'FORGE.exe'))) { throw "O build não gerou $Src\FORGE.exe" }

  Write-Passo 'Verificando o pacote (sobe com banco temporário e confere as rotas)...'
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("forge-enviar-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    $env:ORCH_DESKTOP_SMOKE = Join-Path $tmp 'smoke.json'; $env:ORCH_DESKTOP_DATA = Join-Path $tmp 'data'
    Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
    # sobe com o nome "FORGE DEV.exe" e SEM argumento: confere que o próprio nome do executável já o torna o DEV (um clique direto nele nunca abre com os dados do normal)
    $exeTeste = Join-Path $Src $DevExe
    Copy-Item -LiteralPath (Join-Path $Src 'FORGE.exe') -Destination $exeTeste -Force
    try {
      $p = Start-Process -FilePath $exeTeste -PassThru
      if (-not $p.WaitForExit(120000)) { Stop-Process -Id $p.Id -Force; throw 'A verificação do pacote não terminou em 120 s.' }
    } finally { Remove-Item -LiteralPath $exeTeste -Force -ErrorAction SilentlyContinue }
  } finally { Remove-Item Env:ORCH_DESKTOP_SMOKE, Env:ORCH_DESKTOP_DATA -ErrorAction SilentlyContinue }
  $smoke = $null
  try { $smoke = Get-Content -LiteralPath (Join-Path $tmp 'smoke.json') -Raw | ConvertFrom-Json } catch { }
  Start-Sleep -Milliseconds 800
  try { Remove-Item -Recurse -Force $tmp } catch { }
  if (-not $smoke -or -not $smoke.ok -or $smoke.mode -ne 'dev') { throw 'O pacote novo NÃO passou na verificação. Nada foi alterado.' }
  Write-Passo "Pacote verificado (modo $($smoke.app))."
  if ($SoConstruir) { Write-Passo 'Pronto: pacote montado e verificado. Nada foi instalado nem fechado.'; exit 0 }

  # ---------- 2) confirmação e etapa destacada ----------
  $normalAberto = [bool](Get-Dentro $NormalDir); $devAberto = [bool](Get-Dentro $DevDir)
  if (-not $Sim) {
    $linhas = @('Enviar o código desta pasta?', '')
    $alteradas = @(git -C $Repo status --porcelain 2>$null).Count
    if ($alteradas -gt 0) { $linhas += "• Há $alteradas arquivo(s) alterado(s) ou novo(s) ainda NÃO commitado(s): eles vão junto." }
    if ($normalAberto) { $linhas += '• O FORGE normal está aberto e será FECHADO (os terminais dele são encerrados) e não é reaberto.' }
    if ($devAberto) { $linhas += '• O FORGE DEV está aberto e será REINICIADO (terminais voltam pela restauração; missões esperam o Retomar).' }
    if ($CopiarMeusDados) { $linhas += "• Primeira vez: os dados do FORGE normal serão COPIADOS para o FORGE DEV. A pasta original é renomeada (vira o backup) e o normal recomeça limpo." }
    if ($SubstituirDadosDoDev) { $linhas += '• O que o FORGE DEV tem hoje será guardado de lado (renomeado, não apagado).' }
    if ($Envio) { $linhas += '• O commit da versão (e os anteriores ainda não enviados) vai ao GitHub depois de instalar.' }
    $linhas += '• As versões anteriores ficam em "FORGE.prev" e "FORGE DEV.prev".'
    if ((Show-Aviso ($linhas -join "`n") 'YesNo').Trim() -ne 'Yes') { Write-Passo 'Cancelado. Nada foi alterado.'; exit 1 }
  }
  New-Item -ItemType Directory -Force -Path (Join-Path $AppData 'FORGE DEV') | Out-Null
  $logFile = Join-Path $AppData 'FORGE DEV\enviar.log'
  Add-Content -LiteralPath $logFile -Value "---- $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ----" -Encoding UTF8
  $cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -Destacado -Sim -Log `"$logFile`" -NormalDir `"$NormalDir`" -DevDir `"$DevDir`" -AppData `"$AppData`""
  if ($Envio) { $cmd += " -Envio `"$Envio`"" }
  if ($CopiarMeusDados) { $cmd += ' -CopiarMeusDados' }
  if ($SubstituirDadosDoDev) { $cmd += ' -SubstituirDadosDoDev' }
  # Win32_Process.Create: o processo nasce FORA da árvore do FORGE DEV; o taskkill /T do desligamento dele não o alcança.
  $r = Start-Oculto $cmd $Repo
  if ($r.ReturnValue -ne 0) { throw "Não foi possível iniciar a atualização em segundo plano (código $($r.ReturnValue))." }
  Write-Passo "Atualização em segundo plano (log: $logFile). Se esta janela fechar, ela continua."
  $fim = (Get-Date).AddMinutes(15); $lidas = 0
  while ((Get-Date) -lt $fim) {
    Start-Sleep -Seconds 2
    $todas = @(Get-Content -LiteralPath $logFile -Encoding UTF8)
    $inicio = 0; for ($i = $todas.Count - 1; $i -ge 0; $i--) { if ($todas[$i] -like '---- *') { $inicio = $i + 1; break } } # só a execução atual
    $atual = if ($inicio -lt $todas.Count) { @($todas[$inicio..($todas.Count - 1)] | Where-Object { $_ }) } else { @() }
    for ($i = $lidas; $i -lt $atual.Count; $i++) { Write-Host $atual[$i] }
    $lidas = $atual.Count
    if ($atual | Where-Object { $_ -match ' ERRO\b' }) { exit 1 }
    if ($atual | Where-Object { $_ -match ' FIM\b' }) { exit 0 }
  }
  exit 0
}

# ---------- 3) a 5) etapa destacada ----------
$abriuNormal = $false; $abriuDev = $false
try {
  Write-Passo 'Iniciando a atualização.'
  # anotado ANTES de fechar: se o fechamento estourar o tempo, o catch ainda sabe o que reabrir
  $abriuNormal = [bool](Get-Dentro $NormalDir); $abriuDev = [bool](Get-Dentro $DevDir)
  [void](Close-Gracioso $NormalDir 'FORGE normal' 60)
  [void](Close-Gracioso $DevDir 'FORGE DEV' 90)

  Write-Passo 'Instalando no FORGE normal...'
  Install-Pasta $Src $NormalDir 'FORGE.exe'
  Write-Passo 'Instalando no FORGE DEV...'
  Install-Pasta $Src $DevDir $DevExe

  # Por último, porque é o único passo difícil de desfazer: se algo falhar antes, os dados continuam onde estavam.
  if ($CopiarMeusDados) {
    Write-Passo 'Copiando os dados do FORGE normal para o FORGE DEV (a pasta original vira o backup)...'
    $extra = @(); if ($SubstituirDadosDoDev) { $extra += '--substituir-dev' }
    $saida = & node (Join-Path $PSScriptRoot 'copy-data-to-dev.cjs') --appdata $AppData @extra
    $res = $null; try { $res = ($saida | Select-Object -Last 1) | ConvertFrom-Json } catch { }
    if (-not $res -or $res.status -ne 'migrated') { throw "A cópia dos dados não foi feita ($($res.status) $($res.detail) $($res.error)). Os dados continuam onde estavam; os programas já foram atualizados." }
    Write-Passo "Dados copiados. Backup do normal: $($res.backup)"
    if ($res.warning) { Write-Passo "AVISO: $($res.warning)" }
    if ($res.skippedLinks -and @($res.skippedLinks).Count -gt 0) { Write-Passo "AVISO: links (atalhos) não copiados: $(@($res.skippedLinks) -join ', ')" }
  }

  Write-Passo 'Abrindo o FORGE DEV...'
  Open-App (Join-Path $DevDir $DevExe)
  if (-not (Wait-Ate { [bool](Get-Dentro $DevDir | Where-Object { $_.MainWindowTitle -like 'FORGE DEV*' }) } 90)) { throw 'O FORGE DEV não abriu em 90 s. A versão anterior está em "FORGE DEV.prev".' }
  Send-Versao $Envio
  Write-Passo 'FIM: FORGE normal e FORGE DEV atualizados.'
  $nota = ''
  if ($res -and $res.backup) { $nota = "`n`nBackup dos dados antigos do FORGE normal (guarda contas e credenciais; apague quando conferir que está tudo no DEV):`n$($res.backup)" }
  [void](Show-Aviso ("FORGE normal e FORGE DEV atualizados. Os terminais voltam ao abrir o workspace; missões em andamento esperam o Retomar." + $nota))
} catch {
  Write-Passo "ERRO: $($_.Exception.Message)"
  # reabre o que estava aberto, na versão que existir (a troca de pastas nunca deixa a atual pela metade)
  try { if ($abriuDev -and (Test-Path (Join-Path $DevDir $DevExe))) { Open-App (Join-Path $DevDir $DevExe) } } catch { }
  try { if ($abriuNormal -and (Test-Path (Join-Path $NormalDir 'FORGE.exe'))) { Open-App (Join-Path $NormalDir 'FORGE.exe') } } catch { }
  [void](Show-Aviso "A atualização não foi concluída:`n$($_.Exception.Message)`n`nLog: $Log")
  exit 1
}
