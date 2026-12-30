FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY bin ./bin
COPY src ./src
COPY public ./public

RUN mkdir -p /app/agent-workspace && chown -R node:node /app
USER node

ENV PORT=7860
ENV AGENT_WORKSPACE=/app/agent-workspace

EXPOSE 7860

CMD ["node", "./bin/agent.mjs", "ui"]
