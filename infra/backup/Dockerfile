FROM postgres:17-alpine
RUN apk add --no-cache restic
COPY --chmod=755 job.sh /usr/local/bin/backup-job
USER postgres
WORKDIR /tmp
ENV RESTIC_CACHE_DIR=/tmp/cache
ENTRYPOINT ["backup-job"]
