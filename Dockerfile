# The collectors and their tests, for development. The repo is mounted at /app when it runs.
FROM python:3.15-slim

# git and curl: scripts/fetch_sources.sh. psql: looking at the database from inside.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git curl postgresql-client \
    && rm -rf /var/lib/apt/lists/* \
    # The datasets under data/raw are cloned by the Mac's user and read here as root.
    && git config --system --add safe.directory '*'

WORKDIR /app
COPY requirements.txt requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt
