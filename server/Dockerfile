# BriefReady Backend API Gateway & Deterministic Verification Layer (Node.js)
# Build from the repository root so shared contracts/ can be copied:
#   docker build -f server/Dockerfile .
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3001

WORKDIR /app/server

# Install production dependencies only for better caching and smaller image
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy server source and the shared extraction schema referenced by validator.js
# (/app/server/src/config/validator.js -> ../../../contracts/extraction.schema.json)
COPY server/server.js ./
COPY server/src ./src
COPY contracts/extraction.schema.json /app/contracts/extraction.schema.json

# Run as built-in non-root node user
USER node

EXPOSE 3001

CMD ["node", "server.js"]
