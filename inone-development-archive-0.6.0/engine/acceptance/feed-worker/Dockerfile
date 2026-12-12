ARG BASE_IMAGE=node:22.23.5-bookworm-slim@sha256:47725aca53d3295ec2d3be8f62726599b3033cc262edc2c7e429909b3ac599fc
FROM ${BASE_IMAGE}

USER 0:0
WORKDIR /opt/inone-feed-acceptance
COPY worker.mjs /opt/inone-feed-acceptance/worker.mjs
RUN chmod 0555 /opt/inone-feed-acceptance/worker.mjs
USER 65532:65532
ENTRYPOINT ["node", "/opt/inone-feed-acceptance/worker.mjs"]
