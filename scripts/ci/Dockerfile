FROM node:26.13.1-bookworm@sha256:893ea48106e988a5f91e69629d6472600daa9d0494adf7db87eb0b886ce82255
WORKDIR /opt/preparation
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY scripts/prepare-scanner.mjs ./
COPY scripts/ci/linux-check.sh /opt/linux-check.sh
ENV XDG_CACHE_HOME=/opt/prepared-cache
RUN npm install --global --ignore-scripts --no-fund --no-audit pnpm@11.25.0 \
    && pnpm install --frozen-lockfile --ignore-scripts --store-dir /opt/store \
    && node prepare-scanner.mjs /opt/scanner \
    && chmod -R a+rX /opt/prepared-cache /opt/store
ENV STUDIO_GITLEAKS=/opt/scanner/gitleaks
USER node
WORKDIR /tmp
CMD ["sh", "/opt/linux-check.sh"]
