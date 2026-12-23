FROM node:22-alpine AS build

RUN apk add --no-cache tzdata ca-certificates
ENV TZ=Asia/Ho_Chi_Minh
RUN cp /usr/share/zoneinfo/Asia/Ho_Chi_Minh /etc/localtime \
  && echo "Asia/Ho_Chi_Minh" > /etc/timezone

WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --production=false
COPY . .
RUN yarn build
RUN rm -rf /app/node_modules
RUN yarn install --frozen-lockfile --production --ignore-scripts --prefer-offline

FROM node:22-alpine AS prod

RUN apk add --no-cache ca-certificates tzdata \
  && cp /usr/share/zoneinfo/Asia/Ho_Chi_Minh /etc/localtime \
  && echo "Asia/Ho_Chi_Minh" > /etc/timezone
ENV TZ=Asia/Ho_Chi_Minh

WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/migrations ./migrations
COPY --from=build /app/.env.production.local ./
COPY --from=build /app/package.json /app/next.config.mjs ./
ENV NODE_ENV=production
ENV PORT=3000
# Set CRON_ENABLED=true at runtime only on the single cron instance.
ENV CRON_ENABLED=false
EXPOSE 3000
CMD [ "yarn", "start" ]
