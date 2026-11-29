# Deploy do PulseBoard

Três formas de rodar, da mais simples para a mais completa:

| Como | Para quê | Comando |
|---|---|---|
| `npm`/`mvn` direto | desenvolver | `make dev-api` e `make dev-web` |
| Docker Compose | demonstrar, testar a imagem | `make docker-up` |
| Kubernetes (Kustomize) | servidor de verdade | `make k8s-dev` ou `make k8s-prod` |

## Estrutura

```
deploy/
├── docker/      backend.Dockerfile, frontend.Dockerfile  (contexto de build = raiz do repositório)
├── compose/     docker-compose.yml + .env.example
└── k8s/
    ├── base/        manifestos comuns (Deployment, Service, PVC, Ingress, NetworkPolicy…)
    └── overlays/
        ├── dev/     1 réplica, Secret de exemplo, demo ligada
        └── prod/    3 réplicas do front, TLS, cookie Secure, demo desligada
```

## Docker Compose

```bash
cd deploy/compose
cp .env.example .env     # troque JWT_SECRET e HASH_SECRET
docker compose up --build
```
Front em `http://localhost:3000`, API e Swagger em `http://localhost:8080/swagger-ui.html`.
O banco fica no volume `pulseboard-data`, então `docker compose down` não apaga nada.

## Kubernetes

```bash
# 1) imagens no registry do cluster (ou carregue no kind/minikube)
make docker-build
kind load docker-image pulseboard-backend:4.2 pulseboard-frontend:4.2

# 2) o Secret de verdade
kubectl create namespace pulseboard
kubectl -n pulseboard create secret generic pulseboard-secrets \
  --from-literal=JWT_SECRET="$(openssl rand -base64 48)" \
  --from-literal=HASH_SECRET="$(openssl rand -base64 48)"

# 3) aplique
kubectl apply -k deploy/k8s/overlays/prod
kubectl -n pulseboard rollout status deploy/pulseboard-backend
```

Sem Ingress, para espiar:
`kubectl -n pulseboard port-forward svc/pulseboard-frontend 3000:80`

### Decisões que valem explicar

- **A API tem 1 réplica.** O banco é um arquivo SQLite em volume `ReadWriteOnce`; duas réplicas
  corromperiam o arquivo. Por isso o Deployment usa `strategy: Recreate`. Para escalar de
  verdade, o passo é trocar SQLite por PostgreSQL — o resto dos manifestos continua igual.
- **O front escala à vontade** (sem estado) e tem `PodDisruptionBudget`.
- **O Ingress aponta só para o front-end**, que faz o proxy de `/api` para a API. O navegador
  fala com uma origem só: sem CORS e o cookie `httpOnly` de refresh funciona nativamente.
- **`NetworkPolicy`**: a API só aceita conexão dos pods do front.
- **Contêineres sem privilégio**: `runAsNonRoot`, `readOnlyRootFilesystem`, `drop: ALL`.
  Por isso há `emptyDir` em `/tmp` (API) e em `/app/.next/cache` (front).
- **Sondas em `/v3/api-docs`**: é o único endpoint público da API, então serve de health check
  sem abrir nada a mais.

### Duas pegadinhas conhecidas

1. **`API_URL` é build-arg, não variável de runtime.** O Next resolve os *rewrites* (`/api` →
   API) durante o `next build`. Para apontar para outra API, gere outra imagem.
2. **O build do front precisa de internet** para baixar as fontes (`next/font/google`). Em um
   build fechado, defina `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` ou troque para fontes locais.

## Variáveis de ambiente

| Variável | Onde | Para quê |
|---|---|---|
| `JWT_SECRET` | API | assina o token de acesso (32+ caracteres) |
| `HASH_SECRET` | API | HMAC dos refresh tokens e dos backups (32+, diferente do anterior) |
| `SECURE_COOKIE` | API | `true` em produção (HTTPS) |
| `DEMO_ENABLED` | API | `false` em produção |
| `DB_PATH` | API | caminho do arquivo SQLite (padrão `/data/pulseboard.db` na imagem) |
| `ANTHROPIC_API_KEY` | API | opcional: respostas do assistente com IA externa |
| `API_URL` | build do front | endereço da API usado no proxy `/api` |
