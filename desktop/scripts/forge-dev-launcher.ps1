# Atalhos e itens fixados ANTIGOS do FORGE DEV (de antes do `npm run enviar`) apontam para este arquivo. Abre o FORGE DEV instalado, se existir;
# senão explica o que fazer. O atalho novo é criado pelo próprio FORGE DEV a cada abertura e aponta direto para o executável.
$Exe = Join-Path $env:LOCALAPPDATA 'Programs\FORGE DEV\FORGE DEV.exe'
if (Test-Path -LiteralPath $Exe) { Start-Process -FilePath $Exe -ArgumentList '--forge-dev'; exit 0 }
Add-Type -AssemblyName System.Windows.Forms
[void][System.Windows.Forms.MessageBox]::Show("O FORGE DEV ainda não foi instalado.`n`nNum PowerShell, na pasta do projeto, rode:`n  npm run enviar -- -CopiarMeusDados`n(só na primeira vez; depois, apenas: npm run enviar)", 'FORGE DEV')
exit 1
