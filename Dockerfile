# ICU Alert Router - Dockerfile
# Multi-stage build for production deployment

# Stage 1: Build stage
FROM node:18-slim AS builder

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* ./

# Install dependencies (including devDependencies for build)
RUN npm ci

# Copy source code
COPY tsconfig.json ./
COPY src/ ./src/

# Build TypeScript
RUN npm run build

# Stage 2: Production stage
FROM node:18-slim AS production

WORKDIR /app

# Create non-root user for security
RUN groupadd -r appuser && useradd -r -g appuser appuser

# Copy package files for production install
COPY package.json package-lock.json* ./

# Install production dependencies only
RUN npm ci --omit=dev && npm cache clean --force

# Copy built files from builder stage
COPY --from=builder /app/dist/ ./dist/
COPY --from=builder /app/src/dashboard/ ./src/dashboard/

# Copy package.json for scripts reference
COPY package.json ./

# Set environment variables with defaults
ENV PORT=8080
ENV EVENT_INTERVAL=5000

# Expose port
EXPOSE 8080

# Change to non-root user
USER appuser

# Run the application
CMD ["node", "dist/app.js"]