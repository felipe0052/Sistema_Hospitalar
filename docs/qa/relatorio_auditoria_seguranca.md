# Relatório de Segurança — Intranet Decós

**Data:** 03/12/2026  
**Escopo:** backend (FastAPI), frontend (React), `docker-compose.yml`, scripts, banco de dados e documentação.

---

## Resumo

| # | Falha | Gravidade | Situação |
| :---: | :--- | :---: | :--- |
| 1 | Segredo real do Google OAuth em `backend/.env.example` | Crítica | Corrigido **(trocar o segredo no Google Cloud)** |
| 2 | `JWT_SECRET` fixo no `docker-compose.yml` e padrão no `config.py` | Crítica | Corrigido |
| 3 | Senhas dos usuários de teste publicadas no `README.md`, docs, coleção API e SQL | Crítica | Corrigido |
| 4 | Senhas do Oracle no código/scripts e porta `1521` exposta para a rede | Crítica | Corrigido |
| 5 | `seed_usuarios.py` com senhas fixas, sobrescrita de contas existentes e execução em produção | Crítica | Corrigido |
| 6 | Bypass do bloqueio de força bruta via `X-Forwarded-For` e risco de DoS de memória | Alta | Corrigido |
| 7 | Enumeração de usuários por ataque de temporização (Timing Attack) no login | Alta | Corrigido |
| 8 | Ex-colaboradores (`INATIVO`) continuavam recebendo eventos internos no Google Agenda | Alta | Corrigido |
| 9 | Confusão de token JWT, replay do `state` e falta de validação de usuário ativo no OAuth Google | Alta | Corrigido |
| 10 | Vazamento de notificações de Reconhecimentos fora da cadeia de comando | Alta | Corrigido |
| 11 | Sanitizador HTML fraco no front-end (XSS) e bypass de URL protocol-relative (`//`) no back-end | Alta | Corrigido |
| 12 | Upload de documentos sem limite de leitura em RAM e aceitação de ZIP genérico/Zip Bomb como `.docx` | Alta | Corrigido |
| 13 | Crash `HTTP 500` em senhas > 72 bytes (`bcrypt`) e ausência de limite no login | Alta | Corrigido |
| 14 | Sessão antiga não invalidada após alteração de e-mail | Alta | Corrigido |
| 15 | Fallback silencioso para mocks sem token, mocks habilitáveis em produção e 3 CVEs altas no `npm` | Alta | Corrigido |
| 16 | `/docs`, `/redoc` e `/openapi.json` abertos em produção | Média | Corrigido |
| 17 | RH podia editar usuários `RH` e `MARKETING` | Média | Corrigido |
| 18 | Rota interna `/_componentes` exposta em produção | Média | Corrigido |
| 19 | Bug de decodificação JWT Base64URL sem padding e falta de sincronização de logout entre abas | Média | Corrigido |
| 20 | Ausência de `HSTS`, `Permissions-Policy`, `Cache-Control: no-store` e headers de segurança no Nginx | Baixa | Corrigido |
| 21 | `frontend/.gitattributes` (LFS) corrompia os PNGs do logo e instrução insegura `chmod 666 /var/run/docker.sock` | Baixa | Corrigido |
| 22 | Erros de lint pré-existentes no CI (`ruff`), bug de data em 29/02 no seed e import duplicado | Baixa | Corrigido |

---

## Detalhes

### 1. Segredo do Google OAuth exposto
`backend/.env.example` continha o Client ID e o Client Secret reais. Qualquer pessoa com acesso ao repositório poderia se passar pela aplicação no Google. **Correção:** valores removidos do arquivo. **Ação obrigatória:** gerar um novo Client Secret no Google Cloud Console e revogar o antigo, que continua no histórico do Git.

### 2. Chave do JWT previsível
A chave aparecia em texto puro no `docker-compose.yml` (sobrescrevendo o `backend/.env`), e o `config.py` tinha um valor padrão. Quem conhece a chave gera tokens de `ADMIN` sem senha e consegue derivar a criptografia dos tokens do Google Agenda. **Correção:** o compose exige `JWT_SECRET` via `.env`. Com `APP_ENV=production` (ou `CORS_ORIGINS` com `https://`), o back-end recusa iniciar se a chave for padrão ou tiver menos de 32 caracteres, e também foi adicionado suporte opcional à chave dedicada `GOOGLE_TOKEN_ENCRYPTION_KEY`.

### 3. Senhas de teste públicas
`README.md`, `docs/qa/roteiro_mvp.md`, `docs/api/colecao.json`, `docs/banco.md`, `docs/deploy.md`, `frontend/LOGIN.md` e comentários SQL listavam e-mails e senhas de todos os perfis e do banco. **Correção:** todas as senhas em texto plano foram removidas e substituídas por variáveis de ambiente e placeholders.

### 4. Credenciais do banco e exposição de rede
Senhas padrão do Oracle estavam no `docker-compose.yml`, no `config.py`, no `iniciar.sh` (passadas na linha de comando do `sqlplus`, visíveis em `ps`) e na documentação, e a porta `1521` ficava aberta em `0.0.0.0`. **Correção:** senhas vêm obrigatoriamente de `ORACLE_PASSWORD` e `DB_PASSWORD` no `.env`; a porta escuta apenas em `127.0.0.1:1521`; o `iniciar.sh` gera `.env` e `backend/.env` com permissão `600` e segredos aleatórios na primeira execução e envia credenciais ao `sqlplus` via `stdin`; em produção, senhas padrão e SQLite são recusados no boot.

### 5. Seed de usuários em produção e sobrescrita de senhas
`backend/scripts/seed_usuarios.py` e `seed_documentos.py` tinham senhas hardcoded e reexecutar o seed sobrescrevia `senha_hash` de usuários já cadastrados. **Correção:** `seed_usuarios.py` é bloqueado em `APP_ENV=production`, nunca sobrescreve senhas existentes e lê `SEED_SENHA` do ambiente (ou gera senha temporária aleatória em desenvolvimento). Criado `backend/scripts/criar_admin.py` para provisionamento seguro do administrador real em produção.

### 6. Bypass da proteção contra força bruta
O login aceitava `X-Forwarded-For` enviado pelo cliente sem restrição e não limitava o crescimento do mapa em memória. **Correção:** `X-Forwarded-For` só é aceito quando a conexão vem de um IP listado em `TRUSTED_PROXIES`; o bloqueio de 5 tentativas/15 minutos é chaveado diretamente pelo e-mail normalizado (impedindo bypass trocando de IP), com poda automática e limite de 10.000 entradas em memória.

### 7. Enumeração de contas por Timing Attack
E-mails inexistentes retornavam sem executar `bcrypt`, criando diferença mensurável de tempo de resposta. **Correção:** o login executa `verificar_senha()` contra um hash `bcrypt` fictício pré-calculado (`_HASH_DUMMY`) mesmo quando o e-mail não existe.

### 8. Ex-colaboradores inativos recebendo eventos no Google Agenda
Ao inativar um usuário, a integração em `INTEGRACOES_GOOGLE` continuava ativa e sincronizando novos eventos internos para a agenda pessoal do ex-funcionário. **Correção:** inativar um usuário revoga/apaga seus vínculos do Google Agenda e as rotinas de sincronização filtram apenas usuários com `STATUS = 'ATIVO'`.

### 9. Falhas no fluxo OAuth 2.0 do Google Agenda
O JWT de `state` não possuía claim de tipo (permitindo confusão com Bearer token de login), podia ser reutilizado por 10 minutos e o callback não conferia se o usuário permanecia ativo. **Correção:** tokens de login agora usam `typ: "access"` e o `state` OAuth usa `typ: "google_oauth_state"`, `ver` e `jti` de uso único (anti-replay), com validação de usuário `ATIVO`, `versao_token` e URL-encoding dos IDs de eventos.

### 10. Vazamento de notificações de Reconhecimentos
`GET /api/v1/notificacoes` não filtrava notificações do tipo `RECONHECIMENTO` conforme o escopo da cadeia de comando, expondo títulos restritos a outros setores. **Correção:** aplicado o mesmo filtro de escopo de reconhecimentos em `notificacao_service._consulta_visiveis()` e protegido `marcar_todas_lidas` contra condição de corrida (`IntegrityError`).

### 11. XSS no front-end e URLs inseguras
`Avisos/index.jsx` sanitizava HTML com regexes simples antes de `dangerouslySetInnerHTML`, o back-end aceitava URLs protocol-relative (`//`) e links externos/OAuth no front-end não validavam protocolo/domínio. **Correção:** criado `frontend/src/utils/security.js` com sanitizador baseado em `DOMParser` (allowlist estrita), `urlHttpSegura()` e `urlGoogleOAuthSegura()`; endurecido `_SanitizadorHTMLAviso` no back-end (decodificação de entidades, remoção de caracteres de controle, bloqueio de `//`, `svg` e `math`) e definidos `max_length` em `AvisoIn`, `EventoIn` e `FaqIn`.

### 12. Uploads de documentos inseguros
`routers/documentos.py` carregava uploads inteiros na RAM antes de checar o limite de 20 MB, `.docx` validava apenas os 4 bytes `PK\x03\x04` (aceitando qualquer ZIP ou Zip Bomb) e `Content-Disposition` não sanitizava aspas/quebras de linha. **Correção:** leitura por blocos com teto rígido, validação estrutural de pacote OOXML DOCX via `zipfile` (`[Content_Types].xml`, `word/document.xml`, anti-path-traversal e teto de 100 MB descomprimidos), sanitização do header `Content-Disposition`, truncamento `nome_arquivo[:255]` na edição e validação `relative_to` em `caminho_arquivo()`.

### 13. Limite de 72 bytes do `bcrypt`
Senhas entre 73 e 128 bytes causavam `ValueError` (`HTTP 500`) no `bcrypt`, e `LoginRequest.senha` não possuía `max_length`. **Correção:** validação explícita de `<= 72` bytes UTF-8 retornando `HTTP 422` no back-end e feedback inline em `AdminUsuarios`, além de `max_length=128` no login.

### 14. Troca de e-mail sem revogação de sessão
Alterar o e-mail de um usuário não invalidava tokens emitidos anteriormente. **Correção:** `atualizar_usuario()` incrementa `versao_token` sempre que o e-mail é alterado.

### 15. Fallback para mocks sem token e vulnerabilidades em pacotes npm
`usuarios.js` e `avisos.js` retornavam dados mockados se o token expirasse (`!lerTokenSalvo()`), mocks não eram restritos a desenvolvimento e `npm audit --omit=dev` acusava 3 vulnerabilidades altas em `react-router` e `follow-redirects`. **Correção:** removido fallback `!lerTokenSalvo()`, restringido `useMocks` a `import.meta.env.DEV` em todos os clientes da API e atualizadas as dependências afetadas (`0 vulnerabilities`).

### 16. Documentação da API aberta
**Correção:** em produção (`APP_ENV=production` ou `https://` em `CORS_ORIGINS`), `/docs`, `/redoc` e `/openapi.json` ficam desativados.

### 17. Permissão excessiva do RH
O perfil `RH` podia editar usuários `RH` e `MARKETING`. **Correção:** o RH agora só edita usuários `COLABORADOR` e o próprio cadastro.

### 18. Rota interna `/_componentes` em produção
**Correção:** rota montada apenas quando `import.meta.env.DEV` é verdadeiro e removida importação sem uso em `AppRoutes.jsx`.

### 19. Decodificação JWT e logout entre abas no front-end
`atob()` sem padding `=` podia falhar em payloads Base64URL e encerrar sessão em uma aba não desconectava outras abas em estações compartilhadas. **Correção:** adicionado padding Base64 em `AuthContext.jsx` e listener do evento `storage` para sincronizar logout entre abas.

### 20. Cabeçalhos HTTP de segurança
**Correção:** adicionados `Permissions-Policy`, `Strict-Transport-Security` (em produção) e `Cache-Control: no-store` / `Pragma: no-cache` em `/api/v1/auth` e `/api/v1/usuarios`; no Nginx (`frontend/Dockerfile`), adicionados `server_tokens off`, headers de segurança, bloqueio de dotfiles e `no-store` em `index.html`.

### 21. Git LFS corrompendo logos e `chmod 666 /var/run/docker.sock`
**Correção:** `frontend/.gitattributes` removido (conforme `origin/main`) e `iniciar.sh` corrigido para orientar `sudo usermod -aG docker "$USER"` em vez de `chmod 666`.

### 22. Higiene de código e bugs latentes
**Correção:** corrigidos 19 erros de lint (`ruff`), bug de data em 29/02 no `seed_usuarios.py` e import duplicado em `aviso_service.py`.

---

## Pendências

- **Trocar o Client Secret do Google (item 1)** no Google Cloud Console e revogar o antigo (ainda presente no histórico Git no commit `23a7859`).
- **Revogar o Personal Access Token (PAT) do GitHub** compartilhado no chat durante a clonagem e gerar um novo.
- **Trocar qualquer senha ou chave antiga** que já esteja em uso em servidores.
- **Em produção:** definir `APP_ENV=production`, `TRUSTED_PROXIES` (quando atrás de proxy reverso), `JWT_SECRET` forte (≥ 64 caracteres), `CORS_ORIGINS=https://...`, proteger `.env` com `chmod 600` e criar o primeiro administrador com `python -m scripts.criar_admin`.
- **Avaliar evoluções pós-MVP:** mover o controle de tentativas de login e `jti` OAuth da memória para Redis (ao escalar para múltiplos workers), migrar sessão para cookies `HttpOnly; Secure; SameSite=Lax`, reduzir a validade do token (hoje 8 horas), implementar troca obrigatória de senha no 1º acesso (UC15) e restringir o Modo Leitura à rede interna/VPN do hospital conforme LGPD.

---

## Validação

- **Back-end (`pytest`):** todos os **153 testes automatizados** passam após o merge e as correções (incluindo 12 novos testes de segurança).
- **Lint Back-end (`ruff check .`):** `All checks passed!` (0 erros).
- **Front-end (`npm run lint` e `npm run build`):** 0 erros de TypeScript e build de produção concluído.
- **Dependências Front-end (`npm audit --omit=dev`):** `0 vulnerabilities`.
- **Varredura de segredos:** 0 senhas ou chaves reais expostas fora da suíte de testes.
