# PostgreSQL Migration Guide

## Overview

NEXTURA ships with SQLite for local development. For production, switch to
PostgreSQL for better concurrency, reliability, and scalability.

---

## Option A: Docker (recommended for dev/staging)

### 1. Start PostgreSQL

```bash
docker compose up -d
```

This starts PostgreSQL 16 on port 5432 with the credentials defined in
`docker-compose.yml`.

### 2. Update `.env`

```env
DATABASE_URL="postgresql://nextura:nextura_secret@localhost:5432/nextura"
```

### 3. Switch the Prisma schema

```bash
# Copy the PostgreSQL schema over the SQLite one
cp prisma/schema.postgresql.prisma prisma/schema.prisma
```

### 4. Push the schema

```bash
npx prisma db push
```

### 5. Generate the client

```bash
npx prisma generate
```

### 6. (Optional) Seed data

```bash
npx prisma db seed   # if you have a seed script
```

---

## Option B: Managed PostgreSQL (production)

Use a managed service: **Neon**, **Supabase**, **Railway**, **AWS RDS**, or
**Render PostgreSQL**.

### 1. Get the connection string

Your provider will give you a URL like:

```
postgresql://user:password@host:5432/dbname?sslmode=require
```

### 2. Update `.env`

```env
DATABASE_URL="postgresql://user:password@host:5432/dbname?sslmode=require"
```

### 3. Switch schema and push

```bash
cp prisma/schema.postgresql.prisma prisma/schema.prisma
npx prisma db push
npx prisma generate
```

---

## Migrating Existing Data (SQLite → PostgreSQL)

If you have existing SQLite data you want to keep:

```bash
# 1. Export from SQLite (while still on SQLite schema)
npx prisma db execute --stdin < export.sql

# 2. Or use a tool like pgloader
pgloader sqlite:///prisma/dev.db postgresql://nextura:nextura_secret@localhost:5432/nextura
```

For most cases, starting fresh with `prisma db push` is simpler since user data
is being created from scratch in production anyway.

---

## Using Prisma Migrate (production deploys)

Once on PostgreSQL, switch from `db push` to proper migrations:

```bash
# Create initial migration from current schema
npx prisma migrate dev --name init

# In CI/CD, run:
npx prisma migrate deploy
```

---

## Schema Differences

The PostgreSQL schema (`schema.postgresql.prisma`) includes:

- `@@index` on `User.email`, `User.stripeCustomerId`
- `@@index` on `Account.userId`, `Session.userId`
- `@@index` on `Generation.userId`, `Generation.createdAt`
- Same models and fields as SQLite, fully compatible

---

## Checklist

- [ ] PostgreSQL running (Docker or managed)
- [ ] `DATABASE_URL` updated in `.env`
- [ ] `schema.prisma` swapped to PostgreSQL version
- [ ] `npx prisma db push` successful
- [ ] `npx prisma generate` successful
- [ ] App starts and connects (`/api/health` returns `ok`)
