# 🧪 Testes Automatizados e Garantia de Qualidade (QA)

> [← Voltar ao README](../README.md)

---

## 1. Suíte de Testes Automatizados do Back-end (`pytest`)

O sistema possui uma suíte completa com **113 testes automatizados** distribuídos em 16 módulos de teste, cobrindo regras de negócio, integridade referencial, contratos de entrada/saída, RBAC e segurança:

| Módulo de Teste | Quantidade | Escopo Validado |
| :--- | :---: | :--- |
| `test_auth.py` | 9 | Login JWT, validação de tokens, expiração, renovação e bloqueio de inativos. |
| `test_usuarios.py` | 10 | Criação, edição, validação de e-mails, filtros combinados e trilha de auditoria. |
| `test_avisos.py` | 6 | Publicação, expiração automática, avisos urgentes, destaques e sanitização HTML. |
| `test_eventos.py` | 3 | Cadastro de eventos, filtros por setor/categoria e modo calendário. |
| `test_dashboard.py` | 3 | Resposta consolidada, regras de visibilidade para deslogados e aniversariantes. |
| `test_documentos.py` | 11 | Upload seguro, Magic Bytes, versionamento automático e visualização de PDF. |
| `test_faq.py` | 2 | FAQ estruturado, ordenação customizada e busca com grifo textual. |
| `test_setores.py` | 3 | Setores prediais, múltiplos ramais, unicidade de ramal e exclusão com desvinculação segura. |
| `test_diretorio.py` | 4 | Paginação via view `VW_DIRETORIO`, filtros por andar/setor e ocultação de e-mails para visitante. |
| `test_aniversariantes.py` | 2 | Busca por mês/dia/setor, aniversário do dia e privacidade (sem exposição de ano/idade). |
| `test_seguranca_mvp.py` | 6 | Auditoria de segurança, headers HTTP, proteção anti-bruteforce e matriz RBAC completa. |
| `test_acessos_rapidos.py` | 2 | CRUD de atalhos externos pelo ADMIN, validação de URLs HTTP/HTTPS e bloqueio não-admin. |
| `test_notificacoes.py` | 8 | Disparo por tipo de publicação, leitura persistida individual e bloqueio de duplicatas. |
| `test_reconhecimentos.py` | 20 | Reconhecimentos oficiais do RH (individual e por setor), indicações de colegas e setores, triagem e filtros. |
| `test_google_agenda.py` | 13 | Fluxo OAuth 2.0, criptografia de tokens, sincronização sem duplicidade e resiliência a falhas. |

Para executar toda a suíte de testes do back-end:

**No Windows (PowerShell):**
```powershell
cd Sistema_Hospitalar\backend
.\.venv\Scripts\Activate.ps1
pytest -v
```

**No Windows (CMD):**
```cmd
cd Sistema_Hospitalar\backend
.venv\Scripts\activate.bat
pytest -v
```

**No Linux, macOS ou Git Bash:**
```bash
cd Sistema_Hospitalar/backend
source .venv/bin/activate
pytest -v
```

Para verificar conformidade e linting do código Python (Ruff):
```bash
ruff check .
ruff format --check .
```

## 2. Testes de Qualidade, Tipos e E2E do Front-end

```bash
cd Sistema_Hospitalar/frontend

# Verificação estática de tipos TypeScript
npm run typecheck

# Formatação de código
npm run format

# Validação do empacotamento de produção no Vite
npm run build

# Execução da suíte de testes End-to-End com Playwright
npx playwright install chromium
npm run test:e2e
```
