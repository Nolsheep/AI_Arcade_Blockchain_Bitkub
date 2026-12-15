# Boss Mind: เสิร์ฟเกม (Vite build) + API + relayer ในคอนเทนเนอร์เดียว
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_WC_PROJECT_ID=""
ENV VITE_WC_PROJECT_ID=$VITE_WC_PROJECT_ID
RUN npm run build
ENV NODE_ENV=production BOSSMIND_DATA=/data
EXPOSE 8002
CMD ["node", "server/index.js"]
