// Dados do site num lugar só. As IAs vêm do catálogo do app (client/src/provider-catalog.js); o resto é texto do site.
import { CATALOG } from '@forge/provider-catalog.js';

/** Endereços públicos dos instaladores. Vazios até existir um lugar oficial de download: o botão leva a #baixar e avisa (ver DownloadButtons). */
export const DOWNLOADS = { win: '', mac: '' };
export const DOWNLOAD_PENDING = 'O link público dos instaladores ainda não foi publicado. Ele aparece aqui assim que a versão estiver disponível.';

export const VERSION_TAG = 'Versão 0.1 · pré-lançamento · Windows e macOS';

/** Seções do menu (id da seção -> rótulo). `plans` só aparece se houver PLANOS. */
export const NAV = [
  { id: 'como-funciona', label: 'Como funciona' },
  { id: 'recursos', label: 'Recursos' },
  { id: 'fluxos', label: 'Rotas e fluxos' },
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
      { t: '16 skills prontas', d: 'e loadouts de skills e MCPs por papel' },
      { t: '7 times prontos', d: 'e times montados vaga por vaga' },
      { t: 'Fluxos em DAG', d: 'até 12 etapas, 4 em paralelo, com continueFrom' },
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
  { q: 'Quais IAs funcionam?', a: 'Mais de 8: Claude Code, Codex CLI, Gemini, Cursor, Copilot, Grok e outras, inclusive misturadas na mesma equipe. Você usa a assinatura que já tem com cada uma.' },
  { q: 'Meu código passa por algum servidor do FORGE?', a: 'Não. O FORGE roda na sua máquina e escuta só em 127.0.0.1. Quem fala com o provedor é a CLI oficial de cada IA (o Claude Code com a Anthropic, o Codex CLI com a OpenAI e assim por diante), como já acontece quando você as usa sozinhas.' },
  { q: 'Os agentes mexem na minha branch principal?', a: 'Não. Cada construtor trabalha numa cópia isolada (worktree do git) e faz commits na própria branch. A integração na main é sempre feita por você.' },
  { q: 'Preciso aprovar tudo?', a: 'Por padrão, sim: cada tarefa do Maestro espera o seu sinal. Existe um modo autônomo para quem quiser, e ele só liga se você ligar.' },
  { q: 'O que é o golem de liga?', a: 'É o mascote que o seu trabalho forja. Ele cresce com os tokens que as suas IAs gastam (de Faísca até Titã mítico) e o metal dele é a sua mistura de IAs: Claude é cobre, Codex é cobalto. Martela enquanto os agentes trabalham e cochila quando param. Nada de cuidar: ele nunca adoece nem some.' },
  { q: 'Em quais sistemas roda?', a: 'Windows 10 e 11 (instalador ou versão portátil) e macOS (pacote para Intel; Apple Silicon em validação). Para começar a trabalhar, conecte pelo menos uma assinatura de IA: Claude, ChatGPT (Codex) ou qualquer uma das mais de 8 compatíveis. O Git precisa estar instalado para as cópias isoladas do código.' },
  { q: 'Quanto custa?', a: 'Tem o plano Grátis para experimentar, o Pro por R$ 49 por mês (ou R$ 468 por ano) e o Equipes por R$ 89 por usuário ao mês (ou R$ 852 por usuário ao ano). A assinatura de IA é à parte e continua sua, com o provedor.', link: { href: '#planos', label: 'Ver os planos' } },
];

/** Comparação FORGE x IDEs e chats com IA. */
export const COMPARE = [
  ['Agentes em paralelo', 'até 50 terminais', 'um por vez, na maioria'],
  ['Cópia isolada por agente', 'worktree do git', 'a mesma pasta'],
  ['Quem divide o trabalho', 'o Maestro, com a sua aprovação', 'você'],
  ['Mais de uma IA na mesma tarefa', 'mais de 8 IAs, misturadas na mesma equipe', 'uma por conversa'],
  ['Revisão', 'outro agente, até de outra IA', 'o mesmo que escreveu'],
  ['Assinatura', 'as que você já paga', 'a da ferramenta'],
];
