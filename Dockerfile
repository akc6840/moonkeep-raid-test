FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node server.cjs combat.js ./
USER node
ENV PORT=8787
EXPOSE 8787
CMD ["node","server.cjs"]
