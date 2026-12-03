#!/usr/bin/env bash
set -e

# Cores para o terminal
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # Sem Cor

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="$ROOT_DIR/.run"
mkdir -p "$RUN_DIR"

MODO_DEV=false
PULL_BASE=false

for arg in "$@"; do
    case $arg in
        --dev)
            MODO_DEV=true
            ;;
        --pull)
            PULL_BASE=true
            ;;
    esac
done

gerar_segredo() {
    local tamanho="${1:-32}"
    if command -v openssl &> /dev/null; then
        openssl rand -hex "$tamanho"
    elif command -v python3 &> /dev/null; then
        python3 -c "import secrets; print(secrets.token_hex($tamanho))"
    else
        head -c "$tamanho" /dev/urandom | od -An -tx1 | tr -d ' \n'
    fi
}

garantir_env_local() {
    if [ ! -f "$ROOT_DIR/.env" ]; then
        echo -e "${YELLOW}Arquivo .env não encontrado na raiz. Gerando credenciais aleatórias exclusivas para este ambiente local...${NC}"
        local oracle_sys_pwd
        local db_pwd
        local jwt_secret
        oracle_sys_pwd="Ora$(gerar_segredo 10)9"
        db_pwd="Dec$(gerar_segredo 10)9"
        jwt_secret="$(gerar_segredo 32)"

        umask 077
        cat > "$ROOT_DIR/.env" <<EOF
APP_ENV=development
ORACLE_PASSWORD=${oracle_sys_pwd}
ORACLE_APP_USER=decos
DB_PASSWORD=${db_pwd}
JWT_SECRET=${jwt_secret}
JWT_EXPIRES_MINUTES=480
TRUSTED_PROXIES=
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
FRONTEND_URL=http://localhost:5173
VITE_API_URL=http://localhost:8000/api/v1
STORAGE_BACKEND=local
UPLOAD_MAX_MB=20
EOF
        chmod 600 "$ROOT_DIR/.env"
        echo -e "${GREEN}✓ Arquivo .env criado com permissão 600 e segredos aleatórios.${NC}"
    fi

    # Carrega variáveis do .env com segurança
    set -a
    # shellcheck disable=SC1091
    source "$ROOT_DIR/.env"
    set +a

    if [ ! -f "$ROOT_DIR/backend/.env" ]; then
        umask 077
        cat > "$ROOT_DIR/backend/.env" <<EOF
APP_ENV=${APP_ENV:-development}
TRUSTED_PROXIES=${TRUSTED_PROXIES:-}
DATABASE_URL=oracle+oracledb://${ORACLE_APP_USER:-decos}:${DB_PASSWORD}@localhost:1521/?service_name=FREEPDB1
JWT_SECRET=${JWT_SECRET}
JWT_EXPIRES_MINUTES=${JWT_EXPIRES_MINUTES:-480}
CORS_ORIGINS=${CORS_ORIGINS:-http://localhost:5173}
FRONTEND_URL=${FRONTEND_URL:-http://localhost:5173}
UPLOAD_DIR=./uploads
UPLOAD_MAX_MB=${UPLOAD_MAX_MB:-20}
STORAGE_BACKEND=${STORAGE_BACKEND:-local}
EOF
        chmod 600 "$ROOT_DIR/backend/.env"
    fi
}

aplicar_migracoes_oracle() {
    echo -e "${YELLOW}Garantindo sincronização de tabelas e migrações no Oracle...${NC}"
    for mig in "$ROOT_DIR"/database/migrations_*.sql; do
        if [ -f "$mig" ]; then
            # Passa credenciais via stdin (CONNECT) para não expor senha na lista de processos (ps)
            {
                printf 'CONNECT %s/%s@FREEPDB1\n' "${ORACLE_APP_USER:-decos}" "${DB_PASSWORD}"
                cat "$mig"
                printf '\nEXIT;\n'
            } | docker compose exec -T oracle sqlplus -s /nolog > /dev/null 2>&1 || true
        fi
    done
}

echo -e "${BLUE}====================================================${NC}"
echo -e "${BLUE}    Iniciando Intranet Decós - Sistema Hospitalar   ${NC}"
echo -e "${BLUE}====================================================${NC}"

garantir_env_local

DOCKER_DISPONIVEL=false
if command -v docker &> /dev/null; then
    if docker ps &> /dev/null; then
        DOCKER_DISPONIVEL=true
    else
        echo -e "\n${RED}⚠️  ATENÇÃO: O serviço do Docker não está ativo ou seu usuário não tem permissão.${NC}"
        echo -e "${YELLOW}Para ligar o Docker e liberar seu usuário com segurança (sem chmod 666), execute:${NC}"
        echo -e "   ${GREEN}sudo systemctl start docker${NC}"
        echo -e "   ${GREEN}sudo usermod -aG docker \"\$USER\" && newgrp docker${NC}"
        echo -e "${YELLOW}Tentando subir agora no modo local com SQLite...${NC}\n"
    fi
else
    echo -e "\n${YELLOW}Docker não encontrado no sistema. Usando modo SQLite local...${NC}\n"
fi

cd "$ROOT_DIR"

if [ "$DOCKER_DISPONIVEL" = true ] && [ "$MODO_DEV" = false ]; then
    echo -e "\n${YELLOW}Modo Docker Completo (Oracle + Back-end + Front-end)...${NC}"

    if [ "$PULL_BASE" = true ]; then
        echo -e "${YELLOW}Baixando versões mais recentes das imagens base...${NC}"
        docker compose pull --ignore-pull-failures || true
    fi

    echo -e "${YELLOW}Construindo e atualizando containers com as últimas alterações de código (--build)...${NC}"
    docker compose up -d --build --remove-orphans

    aplicar_migracoes_oracle

    echo -e "${GREEN}✓ Todos os containers foram construídos e iniciados com sucesso!${NC}"

elif [ "$DOCKER_DISPONIVEL" = true ] && [ "$MODO_DEV" = true ]; then
    echo -e "\n${YELLOW}[Modo Dev] Subindo Banco Oracle no Docker e apps localmente com hot-reload...${NC}"
    docker compose up -d oracle
    echo -e "${GREEN}✓ Container do Oracle ativo.${NC}"

    aplicar_migracoes_oracle

    echo -e "\n${YELLOW}Iniciando Back-end local (FastAPI)...${NC}"
    if fuser 8000/tcp &> /dev/null; then
        echo -e "${YELLOW}Porta 8000 já está em uso.${NC}"
    else
        cd "$ROOT_DIR/backend"
        nohup "$ROOT_DIR/backend/.venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000 > "$RUN_DIR/backend.log" 2>&1 &
        echo $! > "$RUN_DIR/backend.pid"
        echo -e "${GREEN}✓ Back-end iniciado. Logs em .run/backend.log${NC}"
    fi

    echo -e "\n${YELLOW}Iniciando Front-end local (Vite dev)...${NC}"
    if fuser 5173/tcp &> /dev/null; then
        echo -e "${YELLOW}Porta 5173 já está em uso.${NC}"
    else
        cd "$ROOT_DIR/frontend"
        nohup npm run dev > "$RUN_DIR/frontend.log" 2>&1 &
        echo $! > "$RUN_DIR/frontend.pid"
        echo -e "${GREEN}✓ Front-end iniciado. Logs em .run/frontend.log${NC}"
    fi
else
    echo -e "${YELLOW}[Modo SQLite Local] Subindo aplicação com banco local...${NC}"

    cd "$ROOT_DIR/backend"
    if ! fuser 8000/tcp &> /dev/null; then
        DATABASE_URL="sqlite:///./hospital.db" nohup "$ROOT_DIR/backend/.venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000 > "$RUN_DIR/backend.log" 2>&1 &
        echo $! > "$RUN_DIR/backend.pid"
        echo -e "${GREEN}✓ Back-end iniciado com SQLite.${NC}"
    fi

    cd "$ROOT_DIR/frontend"
    if ! fuser 5173/tcp &> /dev/null; then
        nohup npm run dev > "$RUN_DIR/frontend.log" 2>&1 &
        echo $! > "$RUN_DIR/frontend.pid"
        echo -e "${GREEN}✓ Front-end iniciado.${NC}"
    fi
fi

echo -e "\n${GREEN}====================================================${NC}"
echo -e "${GREEN}    Projeto pronto para uso (versão mais recente)!  ${NC}"
echo -e "${GREEN}====================================================${NC}"
echo -e "➜ ${BLUE}Front-end:${NC} http://localhost:5173"
echo -e "➜ ${BLUE}Back-end API:${NC} http://localhost:8000"
echo -e "➜ ${BLUE}Documentação (Swagger em dev):${NC} http://localhost:8000/docs"
echo -e "➜ ${BLUE}Para desligar tudo:${NC} ./parar.sh\n"
