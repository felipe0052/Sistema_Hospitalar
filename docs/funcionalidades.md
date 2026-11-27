# ⚙️ Funcionalidades e Módulos Implementados

> [← Voltar ao README](../README.md)

---

Abaixo estão detalhados todos os módulos e capacidades operacionais em funcionamento na aplicação:

## 🔐 1. Autenticação, Controle de Acesso (RBAC) e Modo Visitante (`UC01`, `UC02`, `UC03`)
- **Autenticação JWT (`POST /api/v1/auth/login` e `GET /api/v1/auth/me`):** Criptografia de senhas com algoritmo `bcrypt`, geração de tokens assinados digitalmente com `HS256` (validade de 8 horas) e validação de sessão ativa a cada requisição ou reativação de janela.
- **Revogação Instantânea de Sessão (`VERSAO_TOKEN`):** Toda alteração de perfil, inativação de conta ou redefinição de senha incrementa a versão do token no banco de dados, cancelando imediatamente o acesso de sessões antigas sem depender de expiração de cache.
- **Proteção Anti-Força Bruta (`RNF03`):** Limitador de taxa em memória por endereço IP e e-mail que impõe bloqueio temporário (`HTTP 429 Too Many Requests`) após 5 tentativas incorretas em uma janela de 15 minutos.
- **Mensagem Unificada de Segurança no Login:** Qualquer falha de login (e-mail inexistente, senha incorreta ou usuário inativo) responde com `HTTP 401` e a mensagem uniforme *"E-mail ou senha inválidos. Procure o ADMIN."*, evitando ataques de enumeração de contas.
- **Modo Leitura / Visitante (`modoLeitura`):** Terminais compartilhados no ambiente hospitalar sem autenticação acessam exclusivamente as áreas públicas de consulta (Dashboard básico, Notícias/Avisos, Eventos, Diretório com e-mails ocultos, POPs vigentes e FAQ), com ocultação estrita de formulários de escrita e bloqueio rigoroso no back-end para rotas privadas.
- **Gestão de Usuários e Trilha de Auditoria (`/admin/usuarios`):**
  - Cadastro e edição de colaboradores com filtros por setor, cargo, perfil e status (`ATIVO` / `INATIVO`).
  - Matriz de segurança com trava contra auto-inativação ou auto-rebaixamento do próprio administrador.
  - **Auditoria Imutável (`HISTORICO_ACESSO`):** Rastreamento de data/hora, administrador responsável, atributo modificado (`PERFIL` ou `STATUS`), valor anterior e novo valor.

## 🏠 2. Dashboard Corporativo Integrado (`/`)
- Saudação dinâmica personalizada conforme o turno do dia (*Bom dia / Boa tarde / Boa noite*) e exibição de data por extenso.
- **Endpoint Consolidado de Alta Performance (`GET /api/v1/dashboard`):** Em uma única chamada com *skeletons* de carregamento assíncronos, consolida:
  - Banner de **Avisos Urgentes** com prioridade máxima visual.
  - Carrossel de **Avisos em Destaque** (até 5 publicações).
  - Grade com os **Últimos Comunicados** (5 itens).
  - Agenda com os **Próximos Eventos Institucionais** (5 itens).
  - Bloco de **Aniversariantes do Dia** e contador total de aniversariantes do mês (visível apenas para usuários autenticados).
- **Pop-up Comemorativo de Aniversário (`AniversarioPopup`):** Modal de felicitação institucional exibido automaticamente no primeiro acesso do dia ao colaborador aniversariante, persistido em `localStorage` para não incomodar a rotina de trabalho.

## 📢 3. Mural de Avisos e Notícias Corporativas (`/avisos` e `/avisos/:id` — `UC04`, `UC05`)
- Listagem paginada de comunicados vigentes (`DATA_EXPIRACAO IS NULL OR DATA_EXPIRACAO >= HOJE`) com busca em tempo real (*debounce*) e filtros por categorias (`NOTICIA`, `COMUNICADO`, `PROMOCAO`, `MUDANCA_SETOR`, `DESTAQUE_CORPORATIVO`).
- **Suporte a Avisos Urgentes:** Classificação por prioridade (`NORMAL` vs `URGENTE`), destacando avisos críticos com badge visual pulsante e exibição privilegiada no topo das páginas.
- **Gestão de Conteúdo (`ADMIN`, `RH`, `MARKETING`):** Modal de criação e edição com sanitização de HTML contra vulnerabilidades XSS, controle de data de expiração e modo gerencial (`GET /api/v1/avisos/gestao?incluir_expirados=true`).
- **Gatilho de Notificação:** Publicações classificadas como `NOTICIA` disparam automaticamente uma notificação institucional para todos os colaboradores.

## 📅 4. Agenda e Calendário de Eventos Institucionais (`/eventos` — `UC12`)
- **Dupla Visualização Interativa:** Alternância rápida entre **Modo Lista** (cronograma linear a partir da data atual) e **Modo Calendário Mensal** (grade com marcadores por dia e componente `MiniCalendario`).
- Filtros por categoria (`TREINAMENTO`, `ACAO_INTERNA`, `INSTITUCIONAL`, `OUTRO`), setor realizador e termo de pesquisa.
- Gestão completa de eventos (criação, edição e exclusão segura) para perfis `ADMIN` e `MARKETING`.
- **Notificação de Evento Novo e Evento do Dia:** O cadastro de um evento gera notificação instantânea; além disso, na data do evento, uma notificação comemorativa de `EVENTO_DO_DIA` é disponibilizada automaticamente na central de notificações.

## 📄 5. Central de Documentos, Protocolos e POPs (`/documentos` — `UC06`, `UC07`)
- **Upload Seguro e Blindado (`StorageService`):** Dupla validação por extensão permitida (`.pdf`, `.docx`) e validação em baixo nível de **Magic Bytes** (`%PDF` para PDF e `PK\x03\x04` para DOCX), limite máximo de `20 MB` (`HTTP 413`), proteção contra *Path Traversal* e armazenamento com hashes UUID seguros.
- **Versionamento Automático e Histórico:** O envio de uma nova versão de um protocolo existente arquiva automaticamente a versão anterior (`STATUS_VERSAO = 'ARQUIVADO'`) e eleva a nova versão para vigência ativa (`STATUS_VERSAO = 'VIGENTE'`, `VERSAO + 1`), mantendo o histórico navegável no modal de versões (`/api/v1/documentos/{id}/versoes`).
- **Visualizador Integrado e Download:** Leitura de arquivos PDF diretamente no navegador em modal responsivo (`Content-Disposition: inline`) e opção de download de arquivos originais.
- **Busca Avançada Insensível a Maiúsculas e Acentos:** Pesquisa textual em título, código operacional (ex: `POP-ENF-001`), descrição, categoria e palavras-chave indexadas.

## ❓ 6. Central de Dúvidas e FAQ (`/faq` — `UC09`)
- Base de conhecimento com perguntas e respostas agrupadas por tópicos essenciais (`Benefícios`, `Escalas`, `Férias`, `Normas Hospitalares`, `Segurança do Paciente`).
- Componentes em acordeão acessíveis com busca textual instantânea e realce visual dos termos encontrados (`<mark>`).
- Painel de administração para inclusão, edição, reordenação de perguntas e exclusão (`ADMIN` e `RH`).

## 🏢 7. Gestão Administrativa de Setores e Ramais (`/admin/setores` — `UC08`)
- Gestão centralizada da estrutura predial e organizacional do Hospital Decós.
- Cadastro e edição de setores associados ao respectivo andar hospitalar (`Térreo`, `1º andar`, `2º andar`, etc.) e com **múltiplos ramais telefônicos** vinculados (garantindo unicidade global de ramais no hospital).
- Exclusão segura de setores: exibe aviso quando há colaboradores vinculados e, caso confirmada, remove o setor e seus ramais desvinculando os colaboradores associados.

## ☎️ 8. Diretório de Colaboradores e Guia Telefônico (`/diretorio` — `UC10`)
- **Aba Colaboradores:** Consulta paginada alimentada pela view otimizada `VW_DIRETORIO`, exibindo apenas colaboradores com status `ATIVO`, com filtros por setor, andar e busca por nome ou cargo. Conta com modal de detalhes e atalhos rápidos **"Copiar Ramal"** e **"Copiar E-mail"**. No Modo Visitante, e-mails são protegidos para resguardar a privacidade.
- **Aba Guia de Ramais:** Estrutura telefônica organizada hierarquicamente por andar e setor, com botões para cópia imediata do número do ramal.

## 🎂 9. Mural de Aniversariantes do Mês (`/aniversariantes` — `UC11`)
- Navegação mensal com atalho rápido para o mês corrente, filtro por dia específico (1 a 31), filtro por setor e busca nominal.
- Destaque com moldura comemorativa e selo *"Aniversariante do dia!"* para os colaboradores que festejam na data atual.
- **Privacidade por Design:** Conforme exigido pela governança de dados e pelo caso de uso `UC11`, o sistema jamais expõe o ano de nascimento ou a idade dos colaboradores. Restrito a usuários autenticados.

## 🏆 10. Mural de Reconhecimentos e Indicações de Colegas e Setores (`/reconhecimentos`)
- **Reconhecimentos Oficiais Concedidos pelo RH:** Publicações formais de valorização funcional tanto para **colaboradores individuais** quanto para **setores/equipes inteiras** (`ALVO_TIPO: 'COLABORADOR' | 'SETOR'`), em quatro categorias (`PROMOCAO`, `DESTAQUE`, `TEMPO_DE_CASA`, `AGRADECIMENTO`), com mensagem personalizada e destaque institucional.
- **Indicações Entre Colegas e de Equipes:** Qualquer colaborador autenticado pode submeter uma indicação de reconhecimento para valorizar o trabalho de um colega ou de um setor hospitalar completo, com justificativa fundamentada (com validação anti-autoindicação).
- **Filtros Avançados:** Filtro por público-alvo (Todos, Colaboradores, Setores), filtro por categoria de reconhecimento e filtro por setor (que reúne tanto reconhecimentos do setor quanto de colaboradores a ele vinculados).
- **Painel de Triagem do RH:** Interface exclusiva para a equipe de Gestão de Pessoas analisar indicações pendentes (individuais ou de setores), aprovando-as com pré-preenchimento automático (o que gera a publicação oficial no mural e dispara notificação) ou recusando-as com registro interno.
- **Aba "Minhas Indicações":** Espaço onde o colaborador acompanha o andamento de todas as indicações submetidas.

## 🔔 11. Central Unificada de Notificações Internas (`/notificacoes` e Dropdown no Header)
- Sino interativo no cabeçalho com contador dinâmico de notificações não lidas.
- Disparo automático de notificações para eventos centrais da plataforma:
  - `NOTICIA`: publicação de novo comunicado com categoria de notícia.
  - `EVENTO`: agendamento de novo treinamento ou evento institucional.
  - `EVENTO_DO_DIA`: lembrete automático gerado no dia de ocorrência de um evento.
  - `RECONHECIMENTO`: publicação de um novo reconhecimento funcional.
- **Persistência Individual de Leitura (`NOTIFICACOES_LIDAS`):** Cada colaborador possui seu próprio histórico de leitura, com botões para marcar individualmente ou acionar "Marcar todas como lidas".
- Desduplicação garantida em nível de banco de dados (`UQ_NOTIF_REFERENCIA`).

## 📅 12. Integração Opcional com o Google Agenda (`/perfil/integracoes`)
- Conexão OAuth 2.0 segura com a API do Google Calendar (`calendar.events`), respeitando a decisão e consentimento individual de cada colaborador.
- **Segurança de Credenciais:** O *refresh token* concedido pelo usuário é armazenado com criptografia simétrica reversível Fernet (`cryptography`), garantindo que o segredo nunca permaneça em texto puro no banco de dados.
- **Sincronização em Um Clique:** Botão "Sincronizar eventos com Google Agenda" que transfere os eventos futuros da intranet para a agenda pessoal do usuário.
- Controle rigoroso contra duplicidades na agenda através da tabela de vínculo `EVENTOS_GOOGLE`.

## 🧭 13. Botão Flutuante de Acesso Rápido (`QuickAccessFab`) e Gestão (`/admin/acesso-rapido`)
- Menu flutuante discreto e acessível no canto inferior direito para acesso rápido a ferramentas hospitalares externas (ex.: Prontuário Eletrônico, Portal de Exames, E-mail Corporativo, Folha de Ponto).
- **Gestão Exclusiva para Administradores (`/admin/acesso-rapido`):** Painel para cadastrar novos atalhos com validação de URL segura (`http://` ou `https://`), descrição, ícone e reordenação com botões de subir/descer prioridade.
- Atualização em tempo real: o menu recarrega os itens ativos ao ser aberto, refletindo alterações administrativas sem necessidade de recarregar a página.

## 🎨 14. Experiência de Interface, Modo Escuro e Design System
- **Tema Claro e Escuro (`Light / Dark Mode`):** Gerenciado com hook reativo `useTheme`, classes CSS dedicadas (`styles/dark.css`), sincronização entre abas do navegador e persistência no `localStorage`.
- **Paleta Visual Corporativa:** Identidade visual alinhada às diretrizes do Hospital Decós, priorizando os tons bordô/vinho corporativo (`#800020`), contrastes confortáveis e tipografia padronizada.
- **Biblioteca de 16 Componentes Modulares (`src/components/ui/`):** `Button`, `Input`, `Textarea`, `Select`, `DateInput` (seletor customizado), `SearchInput`, `Modal`, `ConfirmDialog`, `Table`, `Pagination`, `Badge`, `Card`, `Skeleton`, `EmptyState`, `ErrorBanner` e `Toast`.
- Catálogo de componentes acessível na rota `/_componentes`.
