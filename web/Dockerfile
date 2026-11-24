# The website, for development only. This is not the image that serves the live site.
FROM node:26-slim

# psql: scripts/db-test.sh applies the collectors' schema with it.
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-client \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/web
COPY package.json package-lock.json ./
RUN npm ci
