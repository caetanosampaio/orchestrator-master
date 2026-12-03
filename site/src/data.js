// Dados do site num lugar só. As IAs vêm do catálogo do app (client/src/provider-catalog.js); o resto é texto do site.
import { CATALOG } from '@forge/provider-catalog.js';

/** Endereços públicos dos instaladores. Vazios até existir um lugar oficial de download: o botão leva a #baixar e avisa (ver DownloadButtons). */
export const DOWNLOADS = { win: 'https://github.com/caetanosampaio/forge-releases/releases/latest/download/FORGE-Setup.exe', mac: 'https://github.com/caetanosampaio/forge-releases/releases/download/mac/FORGE-mac.dmg' };
export const DOWNLOAD_PENDING = 'O link público dos instaladores ainda não foi publicado. Ele aparece aqui assim que a versão estiver disponível.';

export const VERSION_TAG = 'Versão 0.1 · pré-lançamento · Windows e macOS';

/** Seções do menu (id da seção -> rótulo). `plans` só aparece se houver PLANOS. */
export const NAV = [
  { id: 'como-funciona', label: 'Como funciona' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'chat', label: 'Chat' },
  { id: 'recursos', label: 'Recursos' },
  { id: 'seguranca', label: 'Segurança' },
  { id: 'planos', label: 'Planos', plans: true },
  { id: 'perguntas', label: 'Perguntas' },
];

/** IAs do catálogo do app, todas apresentadas como compatíveis (o servidor tem provider para cada uma em server/providers/). */
export const AIS = CATALOG.map((x) => ({ id: x.id, name: x.full || x.label, short: x.label, color: x.color }));

/** Planos (preços aprovados; sem link de checkout ainda: o botão leva a #baixar). Lista vazia = a seção e o link do menu somem. Ao mudar, ajuste também a pergunta "Quanto custa?" em FAQ. */
export const PLANOS = [
  {
    nome: 'Grátis', descricao: 'Para conhecer o FORGE com a assinatura de IA que você já tem.',
    mensal: { preco: 'R$ 0', periodo: '' }, anual: { preco: 'R$ 0', periodo: '' },
    itens: [
      { t: 'Maestro via MCP', d: 'divide o pedido e envia as tarefas com a sua aprovação' },
      { t: '4 terminais em paralelo', d: 'num workspace' },
      { t: 'Worktrees isolados', d: 'uma cópia do código por agente' },
      { t: 'Claude, Codex e mais de 8 IAs', d: 'com a assinatura que você já paga' },
      { t: 'Squads básicos', d: 'Dupla, Squad e Squad de 6' },
      { t: 'Limites em tempo real', d: 'janela de 5 h e semana de cada IA' },
    ],
    botao: 'Baixar grátis',
  },
  {
    nome: 'Pro', descricao: 'A ADE completa, para quem trabalha com agentes todo dia.', destaque: true, selo: 'Recomendado',
    mensal: { preco: 'R$ 49', periodo: '/mês' }, anual: { preco: 'R$ 39', periodo: '/mês', nota: 'R$ 468 cobrados uma vez por ano' },
    itens: [
      { t: 'Tudo do Grátis', d: 'em quantos workspaces quiser' },
      { t: '50 terminais em paralelo', d: 'agentes sem fila' },
      { t: 'Harness completo', d: '16 tipos de tarefa roteados por IA, modelo e esforço' },
      { t: 'Agentes personalizados', d: 'até 20 no harness, com instrução própria' },
      { t: '17 skills prontas', d: 'e loadouts de skills e MCPs por papel' },
      { t: '7 times prontos', d: 'e times montados vaga por vaga' },
      { t: 'Missões em etapas', d: 'até 12 etapas, 4 em paralelo, com verificação e agenda' },
      { t: 'Multi-conta e telemetria', d: 'tokens e custo por agente' },
      { t: 'Modo autônomo e Painel Live', d: 'opcionais, quando você quiser' },
    ],
    botao: 'Assinar o Pro',
  },
  {
    nome: 'Equipes', descricao: 'Para times que querem os mesmos padrões em todas as máquinas.',
    mensal: { preco: 'R$ 89', periodo: '/usuário/mês' }, anual: { preco: 'R$ 71', periodo: '/usuário/mês', nota: 'R$ 852 por usuário, cobrados uma vez por ano' },
    itens: [
      { t: 'Tudo do Pro', d: 'para cada pessoa do time' },
      { t: 'Harness compartilhado', d: 'as mesmas rotas, agentes e skills para todos' },
      { t: 'Times compartilhados', d: 'a mesma composição de squad em toda máquina' },
      { t: 'Gestão de assentos', d: 'adicione e remova pessoas quando quiser' },
      { t: 'Faturamento único', d: 'uma cobrança para a empresa' },
    ],
    botao: 'Assinar para a equipe',
  },
];

/** Perguntas frequentes. `a` pode ter um link simples para #planos (renderizado pela seção). */
export const FAQ = [
  { q: 'O que é o FORGE?', a: 'Um app de desktop para Windows e macOS que coordena agentes de IA de programação. Ele abre vários terminais lado a lado, cada um com um agente, e um Maestro que divide o pedido entre eles, com a sua aprovação, cópias isoladas do código, revisão e relatório de entrega.' },
  { q: 'O que é uma ADE e como ela difere de uma IDE?', a: 'ADE é um ambiente de desenvolvimento com agentes. Uma IDE foi feita para você editar arquivos; uma ADE é feita para você coordenar vários agentes que editam, testam e revisam ao mesmo tempo, e para você decidir o que entra no código.' },
  { q: 'Preciso de chave de API?', a: 'Não. O FORGE usa a CLI de cada IA com o login da sua assinatura. O consumo sai do seu plano, e o FORGE mostra quanto cada agente usou.' },
  { q: 'Quais IAs funcionam?', a: 'Mais de 8: Claude Code, Codex CLI, Gemini, Cursor, Copilot, Grok e outras, com a assinatura que você já tem. Claude Code e Codex têm a integração completa; Gemini, Cursor e Copilot recebem tarefas do Maestro depois que o terminal se conecta a ele; as demais abrem como terminal livre, ao lado dos outros. Em Configurações > Suas IAs, o botão Testar integração confirma como cada uma funciona na sua máquina.' },
  { q: 'Meu código passa por algum servidor do FORGE?', a: 'Não. O FORGE roda na sua máquina e escuta só em 127.0.0.1. Quem fala com o provedor é a CLI oficial de cada IA (o Claude Code com a Anthropic, o Codex CLI com a OpenAI e assim por diante), como já acontece quando você as usa sozinhas.' },
  { q: 'Os agentes mexem na minha branch principal?', a: 'Os construtores trabalham numa cópia isolada (worktree do git) e fazem commits na própria branch: as tarefas do Maestro só chegam à sua branch quando você integra. As missões têm integração automática no fim, que você pode desligar: ela só acontece sem conflito, com a pasta limpa e depois de passar no seu comando de verificação, se houver um. O envio ao remoto é opcional.' },
  { q: 'Preciso aprovar tudo?', a: 'Na instalação nova, cada tarefa do Maestro espera o seu sinal. Existe um modo autônomo, que você liga nas Configurações, com confirmação: com ele, as tarefas são entregues na hora e os terminais novos abrem com acesso total. Nas missões, o acesso total é escolhido por missão.' },
  { q: 'O que são as missões?', a: 'Trabalhos maiores em etapas: cada uma tem papel, IA, modelo e esforço, roda num terminal real e só começa quando as anteriores terminam. Você monta à mão ou conversa com o Planejador, que lê o projeto e propõe as etapas. Dá para agendar, e a missão interrompida espera o seu Retomar.' },
  { q: 'O que é o ferreiro?', a: 'É o mascote que trabalha junto com você. Ele sobe de nível com os tokens que as suas IAs gastam (de Aprendiz até Lenda da forja) e a cada nível ganha roupa, joias, martelo e bigorna novos. Martela enquanto os agentes trabalham e descansa quando param. Nada de cuidar: ele nunca adoece nem some.' },
  { q: 'Em quais sistemas roda?', a: 'Windows 10 e 11, e Macs com chip Apple (M1 ou mais novo). Os instaladores ainda não têm assinatura paga. No Windows, no aviso de editor desconhecido, clique em Mais informações e em Executar assim mesmo. No Mac, depois de tentar abrir, vá em Ajustes do Sistema > Privacidade e Segurança e clique em Abrir mesmo assim. No Mac a atualização ainda é manual: baixe a versão nova aqui.' },
  { q: 'Quanto custa?', a: 'Tem o plano Grátis para experimentar, o Pro por R$ 49 por mês (ou R$ 468 por ano) e o Equipes por R$ 89 por usuário ao mês (ou R$ 852 por usuário ao ano). A assinatura de IA é à parte e continua sua, com o provedor.', link: { href: '#planos', label: 'Ver os planos' } },
];

/** Comparação FORGE x IDEs e chats com IA. */
export const COMPARE = [
  ['Agentes em paralelo', 'até 50 terminais', 'um por vez, na maioria'],
  ['Cópia isolada por agente', 'worktree do git', 'a mesma pasta'],
  ['Quem divide o trabalho', 'o Maestro, com a sua aprovação', 'você'],
  ['Mais de uma IA na mesma tarefa', 'várias IAs na mesma equipe', 'uma por conversa'],
  ['Revisão', 'outro agente, até de outra IA', 'o mesmo que escreveu'],
  ['Assinatura', 'as que você já paga', 'a da ferramenta'],
];
