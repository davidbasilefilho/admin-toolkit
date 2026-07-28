import type { OperationId } from "@admin-toolkit/core";

/** Catálogo único de textos exibidos pela interface. */
export const messages = {
  actions: {
    apply: "Aplicar alterações",
    cancel: "Cancelar",
    close: "FECHAR",
    closeAdministrator: "Enter  FECHAR",
    confirm: "Confirmar aplicação",
    edit: "Editar operação",
    help: "Ajuda",
    preview: "Revisar plano",
    save: "Salvar alterações",
    quit: "Sair",
  },
  app: {
    administratorRequired: "Este aplicativo precisa ser executado como administrador.",
    administratorRestart: "Feche esta janela e execute novamente como administrador.",
    inspectionFailed: "Não foi possível carregar o estado atual do sistema.",
    inspectionLoading: "Inspecionando o sistema...",
    inspectionUnavailable: "A interface permanece bloqueada até que a inspeção seja concluída.",
    order: "ORDEM DE APLICAÇÃO: NOME → DOMÍNIO → SENHA → USUÁRIO",
    restartNotice: "Reinicie manualmente o computador para concluir as alterações.",
    shortTitle: "KIT ADM",
    title: "KIT DE ADMINISTRAÇÃO",
  },
  errors: {
    noChanges: "Selecione pelo menos uma operação antes de revisar o plano.",
    validation: "Revise os campos obrigatórios antes de continuar.",
  },
  fields: {
    accountType: "Tipo de conta",
    currentDomainPassword: "Senha do domínio atual",
    currentDomainUsername: "Usuário do domínio atual",
    destinationDomainPassword: "Senha do domínio de destino",
    destinationDomainUsername: "Usuário do domínio de destino",
    fullName: "Nome completo",
    hostname: "Novo nome do computador",
    localPassword: "Senha",
    localUsername: "Nome de usuário local",
    targetDomain: "Domínio de destino",
  },
  hints: {
    editor: "↑↓ seleciona · E edita · A revisa o plano · H ajuda · Q sai",
    keyboard: "↑↓: operações  E: editar  A: revisar  H: ajuda  Q: sair",
    keyboardCompact: "↑↓ opções | E edita | A revisa | H ajuda | Q sai",
    footerCompact: "↑↓/TAB navega · ENTER ativa · MOUSE: clique/roda",
    footerWide: "↑↓/TAB navega · ENTER ativa · MOUSE: clique seleciona ou ativa · RODA rola",
    password: "A senha permanece somente na memória durante esta sessão.",
  },
  help: [
    "Setas mudam a operação selecionada.",
    "E abre o editor da operação selecionada.",
    "A ativação da operação fica dentro do editor.",
    "A abre o plano, H abre esta ajuda e Q encerra o aplicativo.",
    "Esc remove o foco; pressione Esc novamente para sair.",
  ],
  operations: {
    "change-membership": {
      description: "Ingressar no domínio de destino.",
      title: "Domínio do Active Directory",
    },
    "create-standard-user": {
      description: "Criar uma conta local sem privilégios administrativos.",
      title: "Criar usuário local padrão",
    },
    "rename-computer": {
      description: "Alterar o nome do computador.",
      title: "Nome do computador",
    },
    "set-local-password": {
      description: "Definir a senha de uma conta local.",
      title: "Senha local",
    },
  },
  placeholders: {
    domain: "itu.local",
    fullName: "Ex.: Ana Silva",
    hostname: "Ex.: ESTACAO-001",
    password: "Digite a senha",
    username: "Ex.: itu\\administrador",
  },
  results: {
    completed: "Alterações aplicadas.",
    failed: "A aplicação foi interrompida.",
    title: "Resultado da aplicação",
  },
  sections: {
    accounts: "CONTAS LOCAIS",
    computer: "COMPUTADOR",
    currentDomainCredential: "CREDENCIAL DO DOMÍNIO ATUAL",
    details: "DETALHES",
    operations: "OPERAÇÕES",
  },
  status: {
    disabled: "DESATIVADA",
    enabled: "ATIVADA",
    pending: "PENDENTE",
    success: "CONCLUÍDA",
  },
  values: {
    standardAccount: "Padrão (não administrador)",
  },
  titles: {
    administrator: "Privilégios de administrador necessários",
    confirm: "Confirmar alterações administrativas",
    help: "Atalhos de teclado",
    inspection: "Falha na inspeção do sistema",
    edit: "Editar operação",
    preview: "Plano de execução",
  },
  warnings: {
    confirm: "As alterações serão executadas no computador atual.",
  },
} as const;

/** Obtém o texto da operação sem espalhar rótulos pela interface. */
export function operationText(id: OperationId): (typeof messages.operations)[OperationId] {
  return messages.operations[id];
}
