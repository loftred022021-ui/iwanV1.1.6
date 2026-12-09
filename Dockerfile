# Production Multi-Stage Dockerfile for Iwan
FROM node:22-alpine AS builder

WORKDIR /app

# Install all dependencies (including devDependencies needed for asset minification)
COPY package*.json ./
RUN npm ci --include=dev

# Copy source and run production build (responsive images, CSS/JS minification, SW hash, validation)
COPY . .
RUN npm run build && rm -rf node_modules

# Production runtime image
FROM node:22-alpine AS production

WORKDIR /app

# Install curl for healthcheck
RUN apk add --no-cache curl

# Install production dependencies only
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy built application and assets from builder as non-root node user
COPY --from=builder --chown=node:node /app .

# Ensure runtime writable directories exist and belong to node
RUN mkdir -p /app/logs && chown node:node /app /app/logs

# Expose server port
EXPOSE 3000

# Set production environment
ENV NODE_ENV=production
ENV PORT=3000

# Container Healthcheck (supports dynamic PORT on platforms like Railway)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD sh -c 'curl -f http://localhost:${PORT:-3000}/health || exit 1'

# Run container as non-root node user
USER node

# Start production server
CMD ["node", "server.js"]
