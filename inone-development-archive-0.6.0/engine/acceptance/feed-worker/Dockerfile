ARG BASE_IMAGE
FROM ${BASE_IMAGE}

USER 0:0
WORKDIR /opt/inone-feed-acceptance
COPY worker.mjs /opt/inone-feed-acceptance/worker.mjs
RUN chmod 0555 /opt/inone-feed-acceptance/worker.mjs
USER 65532:65532
ENTRYPOINT ["node", "/opt/inone-feed-acceptance/worker.mjs"]
