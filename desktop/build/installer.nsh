; Página "Agente padrão" do instalador do FORGE (electron-builder inclui este arquivo sozinho: build/installer.nsh).
; Só GRAVA a escolha em %APPDATA%\FORGE\install-prefs.json; quem lê, confere e apaga é o servidor (server/install-prefs.js), na primeira abertura.
; "Decidir depois" e a instalação silenciosa não gravam nada: o setup dentro do FORGE pergunta. Reinstalar e escolher de novo troca o agente padrão.
!include nsDialogs.nsh
!include LogicLib.nsh

!ifndef BUILD_UNINSTALLER
; tudo dentro da macro: as funções usam o MUI2 (incluído depois deste arquivo) e, no portátil, que também inclui este arquivo, nada sobra sem uso (aviso vira erro no electron-builder)
!macro customPageAfterChangeDir
Var ForgeAgent
Var ForgeAgentClaude
Var ForgeAgentCodex
Var ForgeAgentGemini
Var ForgeAgentLater

Function forgeAgentShow
  ${If} ${Silent}
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Agente padrão" "Com qual IA os seus terminais e conversas abrem?"
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 24u "Quando você não escolher outro agente, o FORGE abre este. Dá para trocar depois, em Configurações, ou escolher um diferente em cada workspace."
  Pop $0
  ${NSD_CreateRadioButton} 8u 32u 100% 12u "Claude Code (Anthropic)"
  Pop $ForgeAgentClaude
  ${NSD_CreateRadioButton} 8u 48u 100% 12u "Codex (OpenAI)"
  Pop $ForgeAgentCodex
  ${NSD_CreateRadioButton} 8u 64u 100% 12u "Gemini (Google)"
  Pop $ForgeAgentGemini
  ${NSD_CreateRadioButton} 8u 80u 100% 12u "Decidir depois, dentro do FORGE"
  Pop $ForgeAgentLater
  ${NSD_CreateLabel} 0 104u 100% 24u "O FORGE usa o agente instalado neste computador e a sua própria assinatura. Se ele ainda não estiver instalado, o FORGE mostra como instalar."
  Pop $0
  ; voltar e avançar mantém a escolha
  ${If} $ForgeAgent == "claude"
    ${NSD_Check} $ForgeAgentClaude
  ${ElseIf} $ForgeAgent == "codex"
    ${NSD_Check} $ForgeAgentCodex
  ${ElseIf} $ForgeAgent == "gemini"
    ${NSD_Check} $ForgeAgentGemini
  ${Else}
    ${NSD_Check} $ForgeAgentLater
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function forgeAgentLeave
  StrCpy $ForgeAgent ""
  ${NSD_GetState} $ForgeAgentClaude $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $ForgeAgent "claude"
  ${EndIf}
  ${NSD_GetState} $ForgeAgentCodex $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $ForgeAgent "codex"
  ${EndIf}
  ${NSD_GetState} $ForgeAgentGemini $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $ForgeAgent "gemini"
  ${EndIf}
FunctionEnd

  Page custom forgeAgentShow forgeAgentLeave
!macroend

!macro customInstall
  ${If} $ForgeAgent != ""
    SetShellVarContext current
    CreateDirectory "$APPDATA\FORGE"
    ClearErrors
    FileOpen $0 "$APPDATA\FORGE\install-prefs.json" w
    ${IfNot} ${Errors}
      FileWrite $0 '{"provider":"$ForgeAgent"}'
      FileClose $0
    ${EndIf}
    ${If} $installMode == "all"
      SetShellVarContext all
    ${EndIf}
  ${EndIf}
!macroend
!endif
