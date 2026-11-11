# Opsional: docker build -t lantara . && docker run -d -p 3000:3000 -v lantara-data:/app/data lantara
FROM node:22-alpine
WORKDIR /app
COPY . .
ENV PORT=3000 HOST=0.0.0.0
EXPOSE 3000
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
