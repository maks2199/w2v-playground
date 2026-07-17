# 1. Force the image to use AMD64 architecture so torchtext wheels can be found
FROM --platform=linux/amd64 python:3.11-slim

# Set working directory
WORKDIR /app

RUN apt-get update

# Install curl first
RUN apt-get install -y --no-install-recommends curl

# Install build tools in a separate layer
RUN apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*


# Install uv for faster Python package management
RUN curl -LsSf https://astral.sh/uv/install.sh | sh
ENV PATH="/root/.local/bin:/root/.cargo/bin:$PATH"

# Copy dependency files first for better caching
COPY pyproject.toml uv.lock ./

# 2. Synchronize all project dependencies natively from your uv.lock file
RUN uv sync --frozen --no-dev

# Copy application files
COPY src/bienaley /app/

# Create cache directory for word embeddings
RUN mkdir -p /app/cache

# Expose Flask port
EXPOSE 5002

# Set environment variables
ENV FLASK_APP=word_vector_game.py
ENV PYTHONUNBUFFERED=1
ENV FLASK_RUN_HOST=0.0.0.0
ENV FLASK_RUN_PORT=5002

# Run the application
CMD ["uv", "run", "python", "word_vector_game.py"]
