# BugSense

An intelligent bug severity ranking system that automatically prioritizes bug tickets (P0-P3) using machine learning.

## Features

- **Hybrid ML Pipeline**: Combines PyTorch embeddings with LightGBM classification
- **Event-Driven Architecture**: Kafka streaming, Redis caching, PostgreSQL storage
- **Real-Time Dashboard**: Next.js frontend with live updates and explainability
- **Production-Ready**: Fully containerized with Kubernetes deployment on GKE
- **Sub-200ms Latency**: ONNX-optimized model serving

## Quick Start

### Local Development
```bash
docker compose up
```

Access the dashboard at http://localhost:3000

### Architecture

```
Frontend (Next.js) → Backend API (Node.js) → ML Model (ONNX)
                          ↓
                    Kafka + Redis + PostgreSQL
```

## Project Structure

- `/frontend` - Next.js dashboard with real-time triage UI
- `/backend` - Node.js/TypeScript API with event processing
- `/ml` - PyTorch + LightGBM training and ONNX export
- `/ml/models` - Generated model artifacts (populated via training; empty placeholders committed for structure)
- `/ml/data` - Optional training datasets (ignored except for placeholder)
- `/infra` - Docker, Kubernetes, and Terraform configs
- `/docs` - Architecture docs, model card, deployment guides

## Technology Stack

**ML**: PyTorch, LightGBM, ONNX, scikit-learn
**Backend**: Node.js, TypeScript, Kafka, Redis, PostgreSQL
**Frontend**: Next.js, React, TailwindCSS, WebSockets
**Infra**: Docker, Kubernetes, GKE, Terraform, GitHub Actions

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Model Card](docs/MODEL_CARD.md)
- [API Reference](docs/API.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Local Setup](docs/LOCAL_SETUP.md)

## Resume Highlight

> Developed a machine learning system to automatically rank bug tickets using text embeddings, duplicate signals, and component history; trained a PyTorch + LightGBM hybrid model exported to ONNX.
> Built an event-driven backend with Kafka, Redis caching, and REST APIs deployed on GKE; integrated a real-time Next.js triage dashboard with transparent model explanations and sub-200 ms scoring latency.

## License

MIT
