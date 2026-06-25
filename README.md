# quote-persister

SQS consumer worker that reads scraped quotes from the `scraped-quote-queue`
and upserts them into MongoDB (the same `quotes` collection used by the
`stoic-quote-express-public-api`).

## Architecture

```
scraped-quote-queue (SQS)
        │
        ▼
quote-persister container (Node + MongoDB driver)
        │  upserts each quote (keyed by quote text)
        ▼
MongoDB → quotes collection
```

This is a **separate container** from `quote-extractor` — it has no Playwright
dependency, so the image is small (~150 MB vs ~800 MB for the scraper).

## Local development

```bash
npm install
npm run dev
```

Required environment variables (see `.env`):

| Variable        | Description                                             |
| --------------- | ------------------------------------------------------- |
| `SQS_QUEUE_URL` | URL of the scraped-quote SQS queue                      |
| `MONGODB_URI`   | MongoDB connection string                               |
| `AWS_REGION`    | AWS region (default: `us-east-1`)                       |
| `SQS_ENDPOINT`  | Optional — set for LocalStack (`http://localhost:4566`) |

## Docker

```bash
docker build -t quote-persister .
docker run --env-file .env quote-persister
```

## Infrastructure

The ECS Fargate service, ECR repo, IAM roles, and autoscaling are provisioned
in `quote-extractor/infra/index.ts`. The worker shares the same ECS cluster as
the quote-extractor but runs as its own service with its own task definition.
