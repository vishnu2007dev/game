# Build the TypeScript, then ship only the compiled code and runtime deps.
FROM apify/actor-node:22 AS builder
COPY package*.json .npmrc ./
RUN npm install --include=dev --audit=false
COPY . ./
RUN npm run build

FROM apify/actor-node:22
COPY package*.json .npmrc ./
RUN npm --quiet set progress=false \
    && npm install --omit=dev --omit=optional --audit=false \
    && rm -rf ~/.npm
COPY --from=builder /usr/src/app/dist ./dist
COPY .actor ./.actor
CMD ["npm", "run", "start", "--silent"]
