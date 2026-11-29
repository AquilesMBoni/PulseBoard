# Atalhos do dia a dia. `make` sozinho mostra a lista.
SHELL := /bin/bash
TAG ?= 4.2
REGISTRY ?= pulseboard
COMPOSE := docker compose -f deploy/compose/docker-compose.yml

.DEFAULT_GOAL := help
.PHONY: help dev-api dev-web dev-desktop test test-api test-web e2e \
        docker-build docker-up docker-down docker-logs k8s-dev k8s-prod k8s-delete desktop-build clean

help: ## Mostra esta ajuda
	@grep -hE '^[a-z-]+:.*?## ' $(MAKEFILE_LIST) | awk -F':.*?## ' '{printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

dev-api: ## Sobe a API em http://localhost:8080
	cd backend && mvn spring-boot:run

dev-web: ## Sobe o front em http://localhost:3000
	cd frontend && npm run dev

dev-desktop: ## Abre o app Electron apontando para o front local
	cd desktop && npm start

test: test-api test-web ## Roda os testes dos dois lados
test-api: ## Testes do back-end (JUnit)
	cd backend && mvn -B test
test-web: ## Testes do front-end (Vitest)
	cd frontend && npm test
e2e: ## Testes de ponta a ponta com axe (precisa da API no ar)
	cd frontend && npm run e2e

docker-build: ## Constrói as duas imagens
	docker build -f deploy/docker/backend.Dockerfile  -t $(REGISTRY)-backend:$(TAG)  .
	docker build -f deploy/docker/frontend.Dockerfile -t $(REGISTRY)-frontend:$(TAG) \
	  --build-arg API_URL=http://pulseboard-backend:8080 .

docker-up: ## Sobe tudo com docker compose (precisa de deploy/compose/.env)
	$(COMPOSE) up --build -d && $(COMPOSE) ps
docker-down: ## Derruba e remove os contêineres (o volume do banco fica)
	$(COMPOSE) down
docker-logs: ## Acompanha os logs
	$(COMPOSE) logs -f

k8s-dev: ## Aplica o overlay de desenvolvimento
	kubectl apply -k deploy/k8s/overlays/dev
k8s-prod: ## Aplica o overlay de produção (crie o Secret antes)
	kubectl apply -k deploy/k8s/overlays/prod
k8s-delete: ## Remove tudo do cluster
	kubectl delete -k deploy/k8s/overlays/dev --ignore-not-found

desktop-build: ## Empacota o app de desktop (.AppImage/.deb, .exe ou .dmg)
	cd frontend && npm run build:standalone
	cd desktop && npm run dist

clean: ## Limpa artefatos de build
	rm -rf frontend/.next frontend/test-results backend/target desktop/dist
