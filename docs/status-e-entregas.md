# 📊 Status do Projeto e Progresso das Entregas

> [← Voltar ao README](../README.md)

---

O planejamento do projeto está estruturado em **Fases sequenciais**, cobrindo desde a fundação da infraestrutura e regras centrais do MVP até as funcionalidades avançadas de engajamento e integrações.

> **Status Atual:** ✅ **Fases 1 a 5 concluídas e homologadas (`v1.5-extras`)** — 100% dos 12 Casos de Uso originais (`UC01` a `UC12`), requisitos de segurança (`RNF03`), ajustes pós-entrega (Modo Visitante, Pop-up de Aniversariante, Mensagem Unificada de Login, Acessos Rápidos e Reconhecimento por Setor/Individual) e os recursos avançados da Fase 5 (Reconhecimentos, Notificações, Google Agenda e Avisos Urgentes) implementados e validados com suíte de testes automatizados no back-end e testes E2E com Playwright.

| Fase | Escopo Principal | Casos de Uso / Entregáveis | Status |
| :--- | :--- | :--- | :---: |
| **Fase 1** | **Fundação e Controle de Acesso:** Infraestrutura Docker, DDL Oracle 23ai (8 tabelas + views + seeds), Autenticação JWT com revogação via `VERSAO_TOKEN`, Gestão de Usuários e Trilha de Auditoria, Base React 19 e Design System próprio. | `UC01`, `UC02`, `UC03`, Catálogo `/_componentes` | ✅ **Concluída** |
| **Fase 2** | **Comunicação Corporativa e Visão Geral:** Mural de Avisos e Notícias Corporativas, Agenda de Eventos (Lista e Calendário Mensal), Endpoint consolidado e Tela do Dashboard Integrado, Consultas Analíticas SQL. | `UC04`, `UC05`, `UC12`, Dashboard (`/`) | ✅ **Concluída** |
| **Fase 3** | **Gestão do Conhecimento e Estrutura Física:** Central de POPs e Documentos com Upload Seguro (`StorageService`, Magic Bytes, Versionamento, Leitor PDF), Central de Dúvidas (FAQ), Gestão Administrativa de Setores e múltiplos Ramais. | `UC06`, `UC07`, `UC08`, `UC09`, Coleção Postman | ✅ **Concluída** |
| **Fase 4** | **Diretório, Engajamento e Blindagem do MVP:** Diretório de Colaboradores e Guia Telefônico de Ramais por Andar, Mural de Aniversariantes com Privacidade por Design, Proteção Anti-Força Bruta (`RNF03`), Homologação e Conclusão do MVP. | `UC10`, `UC11`, `RNF03`, Release `v1.0-mvp` | ✅ **Concluída** |
| **Fase 5** | **Extras e Integrações:** Mural de Reconhecimentos (criação pelo RH e indicação entre colegas), Central de Notificações Internas (sino no cabeçalho, leitura persistida), Avisos Urgentes, Integração com Google Agenda (OAuth 2.0 criptografado), Pop-up de Aniversário, Gestão de Acessos Rápidos externos e DDL `04_ddl_extras.sql`. | Reconhecimentos, Notificações, Google Agenda, Acessos Rápidos | ✅ **Concluída** |
