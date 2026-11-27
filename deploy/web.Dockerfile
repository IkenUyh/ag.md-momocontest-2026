# Image nginx phục vụ bản build frontend và chuyển /api sang backend. Build từ gốc repo:
#   docker build -f deploy/web.Dockerfile --build-arg PUBLIC_URL=https://xxx.cloudfront.net .
FROM node:22-alpine AS build

WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./

# Frontend và API cùng một tên miền CloudFront, nên VITE_API_BASE_URL chính là PUBLIC_URL
ARG PUBLIC_URL
ARG BUILD_COMMIT=dev
ENV VITE_API_BASE_URL=${PUBLIC_URL} \
    VITE_USE_MOCK=false \
    BUILD_COMMIT=${BUILD_COMMIT}
RUN test -n "$VITE_API_BASE_URL" || (echo "Thiếu PUBLIC_URL" && exit 1)
RUN npm run build

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/frontend/dist /usr/share/nginx/html
EXPOSE 80
