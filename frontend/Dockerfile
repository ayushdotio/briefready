# BriefReady Frontend (React + Vite)
FROM node:22-alpine

WORKDIR /app

# Install dependencies first for better layer caching
COPY package.json package-lock.json ./
RUN npm ci && npm cache clean --force

# Copy frontend source
COPY . .

EXPOSE 5173

# Bind to 0.0.0.0 so the dev server is reachable from the host port mapping
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
