FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY package.json server.js date-plan.js index.html style.css script.js ./
USER node
EXPOSE 3000
CMD ["node", "server.js"]
