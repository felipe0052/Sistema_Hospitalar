# 🛠️ Arquitetura de Software e Stack Tecnológica

> [← Voltar ao README](../README.md)

---

O sistema adota uma arquitetura em camadas orientada a serviços no back-end e arquitetura modular de componentes orientada a hooks no front-end:

## Front-end (`frontend/`)
- **Núcleo:** React 19 + Vite 8 + JavaScript / TypeScript.
- **Roteamento:** React Router DOM v7 (gerenciando rotas públicas, protegidas por autenticação e restritas por perfis RBAC).
- **Comunicação HTTP:** Axios configurado com cliente centralizado (`client.js`), interceptors para injeção de token JWT e padronização unificada de respostas e erros amigáveis.
- **Estilização e Layout:** Tailwind CSS v4 combinado com variáveis CSS nativas (`variables.css`, `global.css`, `dark.css`).
- **Testes & Qualidade:** Checagem de tipos estáticos (`tsc --noEmit`), formatação e validação com `oxfmt`, e testes End-to-End com Playwright (`@playwright/test`).

## Back-end (`backend/`)
- **Framework Web:** Python 3.12 + FastAPI + Uvicorn (com documentação interativa Swagger UI em `/docs` e ReDoc em `/redoc`).
- **ORM e Acesso a Dados:** SQLAlchemy 2.0 (estilo declarativo moderno `Mapped[...]`) operando com o driver `python-oracledb` em modo *thin* (sem necessidade de instalação do Oracle Instant Client).
- **Validação de Contratos:** Pydantic v2 + `pydantic-settings` para gestão robusta de variáveis de ambiente.
- **Segurança Criptográfica:** Hashing de senhas com `bcrypt`, tokens `PyJWT` (algoritmo `HS256`), criptografia simétrica `cryptography.fernet` para tokens de integrações externas e middleware de cabeçalhos de segurança HTTP.
- **Processamento de Arquivos:** `python-multipart`, `pypdf`, `python-docx` e abstração de storage isolada (`StorageService`).
- **Garantia de Qualidade:** Suíte de testes automatizados com `pytest`, cliente assíncrono `httpx` e análise estática com `Ruff`.

## Banco de Dados e Infraestrutura (`database/` & Docker)
- **Banco de Dados Principal:** **Oracle Database 23ai Free** (`gvenzl/oracle-free:23-slim`) configurado com collation insensível a maiúsculas e acentos (`NLS_COMP=LINGUISTIC`, `NLS_SORT=BINARY_AI`) e fuso horário `America/Sao_Paulo`.
- **Fallback Local SQLite:** Mecanismo inteligente no back-end que permite desenvolvimento e execução de testes em SQLite (`hospital.db`) com registro de funções equivalentes (`SEM_ACENTOS` e busca linguística).
- **Containerização Total:** Orquestração via `docker-compose.yml` integrando banco de dados Oracle, back-end FastAPI e front-end React, com scripts de automação `iniciar.sh` e `parar.sh`.

## Modelagem do Banco de Dados (18 Tabelas + 1 View)
O esquema do banco de dados cobre todas as áreas do sistema:
1. `SETORES`: Cadastro de departamentos, andares prediais e datas de criação.
2. `RAMAIS`: Ramais telefônicos hospitalares com vínculo por chave estrangeira a setores.
3. `USUARIOS`: Contas de colaboradores com cargos, datas de nascimento, hash de senha, perfil e controle de sessão.
4. `HISTORICO_ACESSO`: Trilha imutável de auditoria administrativa de alterações de perfil e status.
5. `AVISOS`: Mural corporativo com controle de vigência, categorias, prioridades (`NORMAL`/`URGENTE`) e destaques.
6. `EVENTOS`: Cronograma de ações internas e treinamentos hospitalares.
7. `DOCUMENTOS`: Metadados e versionamento de POPs e protocolos com controle de vigência (`VIGENTE`/`ARQUIVADO`).
8. `FAQS`: Banco de dúvidas frequentes com categorias e ordenação.
9. `RECONHECIMENTOS`: Registro de homenagens e reconhecimentos emitidos pelo RH.
10. `INDICACOES_RECONHECIMENTO`: Indicações de reconhecimento submetidas por colaboradores e avaliadas pelo RH.
11. `NOTIFICACOES`: Notificações do sistema (`NOTICIA`, `EVENTO`, `EVENTO_DO_DIA`, `RECONHECIMENTO`).
12. `NOTIFICACOES_LIDAS`: Tabela de associação registrando leitura individual por colaborador.
13. `GOOGLE_AGENDA_INTEGRACOES`: Armazenamento de credenciais e tokens criptografados da integração Google.
14. `EVENTOS_GOOGLE`: Mapeamento de eventos sincronizados para o Google Calendar.
15. `ACESSOS_RAPIDOS`: Catálogo de sistemas externos gerenciados pelo administrador.
16. `ONBOARDING_ITENS`: Checklist do novo colaborador (gerenciados por ADMIN/RH).
17. `ONBOARDING_PROGRESSO`: Itens do onboarding concluídos por cada colaborador.
18. `ONBOARDING_CONTATOS`: Guia "quem procurar em cada situação" (responsável, setor e ramal).
- `VW_DIRETORIO`: View relacional otimizada para consulta pública e interna de colaboradores ativos e seus ramais.
