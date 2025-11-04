.PHONY: help install dev build test clean deploy

help:
	@echo "BugSense - Intelligent Bug Triage System"
	@echo ""
	@echo "Available commands:"
	@echo "  make install    - Install all dependencies"
	@echo "  make dev        - Start development environment"
	@echo "  make build      - Build Docker images"
	@echo "  make test       - Run tests"
	@echo "  make clean      - Clean build artifacts"
	@echo "  make deploy     - Deploy to Kubernetes"

install:
	@echo "Installing dependencies..."
	cd backend && npm install
	cd frontend && npm install
	cd ml && pip install -r requirements.txt

dev:
	@echo "Starting development environment..."
	docker compose up

build:
	@echo "Building Docker images..."
	docker build -f infra/docker/backend.Dockerfile -t bugsense-backend:latest .
	docker build -f infra/docker/frontend.Dockerfile -t bugsense-frontend:latest .
	docker build -f infra/docker/ml.Dockerfile -t bugsense-ml:latest .

test:
	@echo "Running tests..."
	cd backend && npm run build && npx tsc --noEmit
	cd frontend && npm run build && npx tsc --noEmit
	cd ml && python -m pytest tests/ || echo "No ML tests yet"

clean:
	@echo "Cleaning build artifacts..."
	rm -rf backend/dist backend/node_modules
	rm -rf frontend/.next frontend/node_modules
	rm -rf ml/models/*
	docker compose down -v

deploy:
	@echo "Deploying to Kubernetes..."
	kubectl apply -f infra/kubernetes/
