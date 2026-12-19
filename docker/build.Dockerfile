FROM --platform=linux/arm64 public.ecr.aws/lambda/nodejs:24

RUN microdnf install -y gcc gcc-c++ make python3 zip binutils && \
    microdnf clean all

WORKDIR /build

RUN npm install -g pnpm@12.30.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# A flat node_modules: the zip must not depend on pnpm's symlinked layout.
RUN pnpm install --prod --frozen-lockfile --config.node-linker=hoisted

COPY scripts/strip-modules.mjs ./strip-modules.mjs
COPY docker/cleanup.mjs ./
RUN node cleanup.mjs

COPY dist/ dist/
COPY run.sh run.sh

RUN chmod +x run.sh && \
    zip -r /build/lambda.zip dist run.sh node_modules
