# 🏥 Intranet Hospitalar Decós Corporativa — Squad 49

![Status do Projeto](https://img.shields.io/badge/Status-Fases%201%20a%205%20Conclu%C3%ADdas%20(v1.5--extras)-success?style=for-the-badge)
![Python](https://img.shields.io/badge/Python-3.12+-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19.0-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8.0-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Oracle](https://img.shields.io/badge/Oracle%20Database-23ai%20Free-F80000?style=for-the-badge&logo=oracle&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)

Plataforma web corporativa desenvolvida pelo **Squad 49** para o **Hospital Decós**, projetada para centralizar a comunicação interna, a gestão e consulta de Procedimentos Operacionais Padrão (POPs), a agenda institucional, a central de dúvidas (FAQ), o mural de reconhecimentos, a central de notificações, a integração opcional com o Google Agenda e o diretório de colaboradores e ramais telefônicos organizados por setor e andar.

---

## 🚀 1. Como Executar o Projeto Localmente

### 1.1. Pré-requisitos
- **Docker Desktop** (no Windows, certifique-se de que o Docker Desktop está aberto e rodando com integração WSL 2 ativada) ou **Docker Engine** no Linux.
- **Python 3.12+** instalado no sistema (no Windows, marque a opção *"Add python.exe to PATH"* durante a instalação).
- **Node.js 20+ (LTS)** e **npm** instalados.
- **Terminal no Windows:** Suporta **PowerShell**, **Prompt de Comando (CMD)**, **Git Bash** ou **WSL**.

---

### 1.2. Opção A — Execução Automatizada com Scripts (`iniciar.sh` / `parar.sh`) ou Docker Compose

O projeto conta com scripts utilitários inteligentes na raiz da pasta `Sistema_Hospitalar/` que detectam o ambiente automaticamente, constroem e sobem os containers, aplicam migrações e configuram contingência automática (fallback para SQLite caso o Docker esteja inativo):

#### ⚡ Método 1 — Via Scripts Automatizados (`iniciar.sh` e `parar.sh`)
*Recomendado para quem usa **Git Bash** (terminal padrão do Git no Windows), **WSL** ou **Linux/macOS**:*

> [!IMPORTANT]
> **Antes de executar os scripts, o Docker deve estar rodando:**
> - **No Windows:** Abra o aplicativo **Docker Desktop** (pelo Menu Iniciar ou atalho da área de trabalho). Aguarde alguns instantes até que o ícone da baleia na barra de tarefas (próximo ao relógio) fique estável e a interface exiba a mensagem em verde **"Engine running"**. (Você pode confirmar se está ativo abrindo um terminal e digitando `docker ps`).
> - **No Linux:** Certifique-se de que o serviço está ativo executando no terminal:
>   ```bash
>   sudo systemctl start docker
>   ```
> *(Nota: Caso o Docker não esteja em execução ao chamar `./iniciar.sh`, o script identificará a indisponibilidade e tentará iniciar automaticamente no modo de contingência local com SQLite `hospital.db`).*

Com o Docker ativo, abra o terminal na pasta `Sistema_Hospitalar` e execute:

```bash
cd Sistema_Hospitalar

# 1. Modo Docker Completo (gera .env local com segredos aleatórios na 1ª execução e sobe Oracle + Back-end + Front-end):
./iniciar.sh

# 2. (Apenas desenvolvimento/homologação) Criar usuários fictícios com senha definida por variável de ambiente:
docker compose exec -e SEED_SENHA="<SENHA_DE_TESTE>" backend python -m scripts.seed_usuarios

# 3. (Opcional em desenvolvimento) Popular o acervo de POPs e documentos hospitalares de exemplo:
docker compose exec -e SEED_ADMIN_PASSWORD="<SENHA_DE_TESTE>" backend python -m scripts.seed_documentos

# 4. (Produção / Entrega à empresa) Provisionar a conta real de administrador sem massa fictícia:
docker compose exec backend python -m scripts.criar_admin

# Alternativa: Modo Híbrido (sobe o Oracle no Docker e roda Back-end e Front-end locais com hot-reload):
./iniciar.sh --dev

# Para parar todos os serviços e encerrar os containers com segurança:
./parar.sh
```

> **Dica para Windows (PowerShell / CMD):** Caso o Git esteja instalado no Windows com os comandos Unix no PATH, você também pode executar os scripts diretamente no PowerShell ou CMD digitando `bash ./iniciar.sh` e `bash ./parar.sh`.

#### 🐳 Método 2 — Via Comandos Nativos do Docker Compose (PowerShell / CMD no Windows)
*Caso prefira rodar os comandos padrão do Docker diretamente no **PowerShell** ou **Prompt de Comando (CMD)** sem passar por scripts bash:*

```bash
cd Sistema_Hospitalar

# 1. Copiar o modelo de variáveis de ambiente na raiz e definir senhas fortes no .env:
cp .env.example .env

# 2. Construir as imagens e iniciar todos os containers (Oracle + Back-end + Front-end):
docker compose up -d --build

# 3. (Desenvolvimento) Criar os usuários de homologação informando a senha via SEED_SENHA:
docker compose exec -e SEED_SENHA="<SENHA_DE_TESTE>" backend python -m scripts.seed_usuarios

# 4. (Produção) Criar o administrador real de forma interativa:
docker compose exec backend python -m scripts.criar_admin

# 5. (Opcional em desenvolvimento) Popular o acervo de POPs e documentos hospitalares de exemplo:
docker compose exec -e SEED_ADMIN_PASSWORD="<SENHA_DE_TESTE>" backend python -m scripts.seed_documentos

# Para parar todos os containers preservando os dados do banco com segurança:
docker compose down
```

- **Aplicação Web (Front-end):** Acesse `http://localhost:5173` no navegador.
- **API REST (Swagger UI):** Acesse `http://localhost:8000/docs`.
- **Healthcheck da API:** `http://localhost:8000/api/v1/health`.

---

### 1.3. Opção B — Inicialização Manual Passo a Passo (Desenvolvimento Local)

Caso prefira executar o Back-end e o Front-end diretamente na sua máquina hospedeira com *hot-reload* imediato:

#### Passo 1 — Subir o Banco de Dados Oracle 23ai no Docker
Abra o terminal (PowerShell, CMD ou Git Bash):
```bash
cd Sistema_Hospitalar
docker compose up -d oracle
```
- Aguarde o container inicializar e ficar saudável (`healthy`). Verifique com: `docker compose ps`.
- **Parâmetros de Conexão (DBeaver / VS Code):** Host `127.0.0.1`, Porta `1521`, Service Name `FREEPDB1`, Usuário `decos` (`ORACLE_APP_USER`), Senha: o valor de `DB_PASSWORD` do seu `.env` local.

#### Passo 2 — Configurar e Iniciar o Back-end (FastAPI)

Abra um novo terminal na pasta `Sistema_Hospitalar/backend`:

**No Windows (PowerShell):**
```powershell
cd Sistema_Hospitalar\backend

# 1. Criar o ambiente virtual Python
python -m venv .venv

# 2. Ativar o ambiente virtual no PowerShell
.\.venv\Scripts\Activate.ps1
# Nota: Se o PowerShell emitir erro sobre execução de scripts bloqueada, execute antes:
# Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

# 3. Instalar as dependências do back-end e dos módulos de IA
pip install -r requirements.txt
pip install -r requirements-ia.txt

# 4. Criar o arquivo de variáveis de ambiente a partir do modelo
cp .env.example .env

# 5. Popular os usuários de teste com senhas criptografadas
python -m scripts.seed_usuarios

# 6. (Opcional) Popular documentos e POPs hospitalares de demonstração
python -m scripts.seed_documentos

# 7. Iniciar a API com recarregamento automático (hot-reload)
uvicorn app.main:app --reload --port 8000
```

**No Windows (Prompt de Comando - CMD):**
```cmd
cd Sistema_Hospitalar\backend
python -m venv .venv
.venv\Scripts\activate.bat
pip install -r requirements.txt
pip install -r requirements-ia.txt
copy .env.example .env
python -m scripts.seed_usuarios
python -m scripts.seed_documentos
uvicorn app.main:app --reload --port 8000
```

**No Linux, macOS ou Git Bash:**
```bash
cd Sistema_Hospitalar/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install -r requirements-ia.txt
cp .env.example .env
python -m scripts.seed_usuarios
python -m scripts.seed_documentos
uvicorn app.main:app --reload --port 8000
```

#### Passo 3 — Configurar e Iniciar o Front-end (React + Vite)

Abra outro terminal na pasta `Sistema_Hospitalar/frontend`:

**No Windows (PowerShell / CMD / Git Bash):**
```powershell
cd Sistema_Hospitalar\frontend

# Copiar arquivo de variáveis de ambiente (.env)
cp .env.example .env
# (No CMD tradicional: copy .env.example .env)

# Instalar as dependências do projeto
npm install

# Iniciar o servidor de desenvolvimento do Vite
npm run dev
```

- Acesse a interface web em **`http://localhost:5173`**.

---

### 1.4. Perfis de Acesso e Provisionamento Seguro

> [!IMPORTANT]
> **Segurança para Entrega em Produção:** Nenhuma senha padrão fica fixa no código ou exposta na documentação.
> - **Em produção (`APP_ENV=production`)**, execute `python -m scripts.criar_admin` para cadastrar o administrador inicial com uma senha forte (o script de seed fictício é bloqueado automaticamente em produção).
> - **Em desenvolvimento/homologação local**, execute `SEED_SENHA="<sua-senha-local>" python -m scripts.seed_usuarios` (se `SEED_SENHA` for omitida em dev, uma senha aleatória temporária é gerada e exibida uma única vez no terminal). O seed nunca sobrescreve a senha de contas já existentes.

Os perfis criados pelo seed de homologação local são:

| Perfil | E-mail (Homologação) | Status | Permissões Principais |
| :--- | :--- | :---: | :--- |
| **Administrador** | `admin@decos.com.br` | `ATIVO` | Acesso irrestrito: gestão de usuários, auditoria, setores/ramais, acessos rápidos, documentos/POPs, FAQ, avisos e eventos. |
| **RH** | `rh@decos.com.br` | `ATIVO` | Cadastro e edição de colaboradores comuns, concessão de reconhecimentos, triagem de indicações, gestão de POPs e FAQ. |
| **Marketing** | `marketing@decos.com.br` | `ATIVO` | Publicação e gestão do mural de avisos/notícias e criação/gerenciamento da agenda de eventos. |
| **Colaborador** | `colaborador@decos.com.br` | `ATIVO` | Consulta ao Dashboard, avisos, eventos, diretório, ramais, aniversariantes, reconhecimentos, POPs e FAQ. |
| **Inativo (Teste)** | `inativo@decos.com.br` | `INATIVO` | Bloqueado no login (`HTTP 401` unificado) e oculto no diretório e aniversariantes. |

---

## 👥 2. Equipe — Squad 49

Projeto desenvolvido pelo **Squad 49** no âmbito do programa **RiseUp — Residência em Software & IA**, em parceria com o **Hospital Decós**.

### Estrutura de Engenharia do Squad (8 Integrantes)

| Frente de Atuação | Responsabilidades no Projeto |
| :--- | :--- |
| **Engenharia de Banco de Dados & Infraestrutura (1)** | Modelagem relacional Oracle 23ai (`01_ddl_mvp.sql`, `04_ddl_extras.sql`), índices, view `VW_DIRETORIO`, consultas analíticas (`docs/consultas.md`), seeds, orquestração Docker Compose e scripts de automação. |
| **Engenharia de Back-end (2–3)** | Arquitetura em camadas com FastAPI + SQLAlchemy 2.0, autenticação JWT/RBAC, proteção anti-força bruta, `StorageService` com Magic Bytes, versionamento de POPs, integrações (Google Calendar) e suíte de testes com `pytest`. |
| **Engenharia de Front-end & UX/UI (4)** | Prototipagem, Design System próprio (`src/components/ui/`), suporte a Tema Claro/Escuro, Modo Leitura, `QuickAccessFab`, acessibilidade e integração das 17 páginas da aplicação em React 19 + Vite. |
| **Qualidade de Software (QA) & Documentação (1)** | Elaboração da coleção de API (`docs/api/colecao.json`), massa de POPs hospitalares de exemplo, roteiros de testes (`docs/qa/roteiro_mvp.md`, `docs/qa/roteiro_extras.md`) e Relatório de Homologação. |

### Integrantes do Squad 49
- **André Felipe Costa Barreto** — Tech Lead / Full-Stack & DevOps
- **Milton Felipe Oliveira Alves** — Engenharia de Back-end & Front-end (Autenticação, RBAC e Arquitetura)
- **George Delgado Gioseffi da Gama** — Engenharia de Back-end & Banco de Dados
- **João Gabriel Mendonça Ribeiro** — Engenharia de Back-end & Banco de Dados
- **João Vitor Nunes Oliveira Alves** — Engenharia de Front-end, UX/UI & QA

---

## 📚 3. Documentação Complementar

### Visão do Projeto e Arquitetura
- 📌 [**Apresentação e Proposta de Valor**](docs/apresentacao-e-proposta.md)
- 📊 [**Status do Projeto e Progresso das Entregas**](docs/status-e-entregas.md)
- ⚙️ [**Funcionalidades e Módulos Implementados**](docs/funcionalidades.md)
- 🛠️ [**Arquitetura de Software e Stack Tecnológica**](docs/arquitetura-e-stack.md)
- 📂 [**Estrutura de Pastas**](docs/estrutura-de-pastas.md)
- 🧪 [**Testes Automatizados e Garantia de Qualidade (QA)**](docs/testes-e-qa.md)

### Banco de Dados, Implantação, API e QA
- 🗄️ [**Documentação do Banco de Dados e Diagrama ER**](docs/banco.md)
- 🔍 [**Catálogo de Consultas SQL e Planos de Execução**](docs/consultas.md)
- 🚀 [**Guia de Implantação e Arquitetura de Produção**](docs/deploy.md)
- 📬 [**Coleção de Endpoints da API (Postman / Insomnia)**](docs/api/colecao.json)
- ✅ [**Relatório de Homologação do MVP (v1.0-mvp)**](docs/qa/relatorio_mvp_aprovado.md)
- 📋 [**Roteiro de Validação do MVP**](docs/qa/roteiro_mvp.md)
- 🎯 [**Roteiro de Validação dos Extras (Fase 5)**](docs/qa/roteiro_extras.md)
- ♿ [**Diretrizes e Auditoria de Acessibilidade (WCAG 2.1 AA)**](docs/qa/acessibilidade_s5.md)
- 📑 [**Acervo de POPs e Protocolos de Exemplo**](docs/exemplos-pops/)
