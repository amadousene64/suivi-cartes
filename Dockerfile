FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
ENV PASSERELLE=http://api-gateway:8080
# Seule cette variable est remplacée dans le modèle : celles de nginx ($uri…) sont préservées.
ENV NGINX_ENVSUBST_FILTER=PASSERELLE
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=builder /app/dist /usr/share/nginx/html
