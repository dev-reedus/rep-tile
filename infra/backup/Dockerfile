FROM postgres:17-alpine
RUN apk add --no-cache restic socat curl && mkdir /schedule /drill && chown postgres /schedule /drill
COPY --chmod=755 schedule.sh /usr/local/bin/backup-schedule
COPY --chmod=755 status.sh /usr/local/bin/backup-status
COPY --chmod=755 job.sh /usr/local/bin/backup-job
USER postgres
WORKDIR /tmp
ENV RESTIC_CACHE_DIR=/tmp/cache
ENTRYPOINT ["backup-job"]
