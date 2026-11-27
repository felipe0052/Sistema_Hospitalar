# 📂 Estrutura de Pastas

> [← Voltar ao README](../README.md)

---

A estrutura interna do repositório da aplicação está organizada de maneira clara e modular:

```text
Sistema_Hospitalar/
├── docker-compose.yml              # Orquestração de containers: Oracle 23ai Free + Back-end + Front-end
├── iniciar.sh                      # Script utilitário para subida automatizada (Docker, --dev ou SQLite)
├── parar.sh                        # Script utilitário para interrupção graciosa dos serviços
├── README.md                       # Visão geral, guia de execução, equipe e índice da documentação
├── database/                       # Scripts de banco de dados, DDL, índices, seeds e migrações
│   ├── init/                       # Scripts executados automaticamente na inicialização do Oracle
│   │   ├── 01_ddl_mvp.sql          # DDL das 8 tabelas principais do MVP e constraints relacionais
│   │   ├── 02_indices_views.sql    # Índices de performance e view VW_DIRETORIO
│   │   ├── 03_seed_base.sql        # Dados semente: setores, ramais, avisos, eventos e FAQs
│   │   └── 04_ddl_extras.sql       # DDL dos Extras (Reconhecimentos, Notificações, Google, Vetores)
│   ├── migrations_acesso_rapido.sql # Migração da tabela ACESSOS_RAPIDOS
│   ├── migrations_avisos_destaque_corporativo.sql # Atualização de categorias de avisos
│   ├── migrations_avisos_imagem_setor.sql         # Imagem e setor nas notícias/avisos
│   ├── migrations_contatos_cargo.sql              # Função (cargo) no "Quem Procurar" do Onboarding
│   ├── migrations_documentos_versionamento.sql    # Ajustes no versionamento de POPs
│   ├── migrations_google_agenda.sql               # Migrações da integração com Google Calendar
│   ├── migrations_google_receber_todos.sql        # Ajustes de parâmetros da sincronização Google
│   ├── migrations_links_aniversario.sql           # Links do pop-up de aniversário cadastrados pelo ADMIN
│   ├── migrations_onboarding.sql                  # Tabelas e conteúdo inicial do Onboarding Digital
│   └── 99_reset.sql                # Script manual para DROP total e limpeza do banco
├── docs/                           # Documentação técnica, arquitetura, QA e coleções
│   ├── apresentacao-e-proposta.md  # Apresentação do problema e proposta de valor
│   ├── status-e-entregas.md        # Status do projeto e progresso das entregas por fase
│   ├── funcionalidades.md          # Detalhamento completo das funcionalidades e módulos
│   ├── arquitetura-e-stack.md      # Arquitetura de software, stack tecnológica e modelagem
│   ├── estrutura-de-pastas.md      # Organização completa de diretórios e arquivos do repositório
│   ├── testes-e-qa.md              # Suíte de testes automatizados e garantia de qualidade (QA)
│   ├── banco.md                    # Dicionário de dados, ER e documentação das tabelas
│   ├── consultas.md                # Consultas analíticas SQL com planos de execução e otimizações
│   ├── deploy.md                   # Guia de implantação e arquitetura de produção
│   ├── api/
│   │   └── colecao.json            # Coleção completa Postman/Insomnia de endpoints REST da API
│   ├── exemplos-pops/              # Acervo com 7 documentos e POPs hospitalares reais (PDF/DOCX)
│   └── qa/                         # Relatórios de testes, auditorias de acessibilidade e roteiros
│       ├── relatorio_mvp_aprovado.md # Homologação dos 12 Casos de Uso (MVP)
│       ├── roteiro_mvp.md          # Roteiro passo a passo de validação do MVP
│       ├── roteiro_extras.md       # Roteiro de validação da Fase 5 (Extras e Integrações)
│       └── acessibilidade_s5.md    # Diretrizes e auditoria de acessibilidade WCAG 2.1 AA
├── backend/                        # API REST em Python 3.12 + FastAPI + SQLAlchemy 2.0
│   ├── Dockerfile                  # Imagem Docker de produção em Python slim com usuário não-root
│   ├── .env.example                # Modelo de variáveis de ambiente do back-end
│   ├── requirements.txt            # Dependências principais (FastAPI, oracledb, pydantic, etc.)
│   ├── pyproject.toml              # Configurações do Pytest e Ruff Linter/Formatter
│   ├── hospital.db                 # Banco de dados SQLite local (usado em modo fallback/testes)
│   ├── scripts/
│   │   ├── seed_usuarios.py        # Popula os 5 usuários de teste com hash bcrypt + 25 colaboradores
│   │   └── seed_documentos.py      # Popula documentos e POPs hospitalares no storage e banco
│   ├── app/
│   │   ├── main.py                 # Entrypoint da aplicação, middlewares, CORS e registro de rotas
│   │   ├── core/                   # Módulos centrais: config, database, security, deps, exceptions
│   │   ├── models/                 # Modelos SQLAlchemy 2.0 (17 entidades mapeadas)
│   │   ├── schemas/                # Schemas Pydantic v2 (validação de entrada/saída)
│   │   ├── services/               # Camada de lógica de negócio e regras hospitalares
│   │   ├── routers/                # 14 routers FastAPI mapeados sob o prefixo /api/v1
│   │   └── storage/                # StorageService e LocalStorage com validação de Magic Bytes
│   └── tests/                      # Suíte de 106 testes automatizados com Pytest (16 módulos)
└── frontend/                       # Single Page Application em React 19 + Vite 8
    ├── Dockerfile                  # Imagem Docker multi-stage para build e execução
    ├── .env.example                # Modelo de variáveis de ambiente (VITE_API_URL, VITE_USE_MOCKS)
    ├── package.json                # Dependências npm e scripts de build, lint, format e test
    ├── vite.config.ts              # Configuração do Vite e servidor de desenvolvimento
    ├── tsconfig.json               # Configurações do TypeScript
    ├── playwright.config.ts        # Configuração de testes End-to-End com Playwright
    ├── e2e/                        # Especificações de testes E2E (login.spec.ts, etc.)
    └── src/
        ├── api/                    # Cliente Axios com interceptors e módulos de integração por recurso
        ├── contexts/               # AuthContext (sessão JWT, modo leitura e controle de estado)
        ├── hooks/                  # Hooks customizados (useAuth, useFetch, useDebounce, useTheme)
        ├── components/
        │   ├── layout/             # Componentes estruturais (Header, Sidebar, AppLayout, FAB, Popups)
        │   └── ui/                 # 16 componentes do Design System (Button, Modal, Table, etc.)
        ├── pages/                  # 17 páginas da aplicação (Dashboard, Avisos, Eventos, POPs, etc.)
        ├── routes/                 # Gerenciamento de rotas públicas, privadas e RBAC
        ├── styles/                 # Folhas de estilo (variables.css, global.css, dark.css)
        └── utils/                  # Funções utilitárias (formatação de datas, sanitização, etc.)
```
