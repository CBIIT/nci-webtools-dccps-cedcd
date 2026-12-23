# -----------------------------------------------------------------------------
# Stage 1: compile the React app. Includes Node, npm, and node_modules only here.
# -----------------------------------------------------------------------------
FROM public.ecr.aws/amazonlinux/amazonlinux:2023 AS builder

RUN dnf -y update \
    && dnf -y install \
    nodejs24 \
    && dnf clean all

RUN npm install -g npm@latest \
    && npm cache clean --force

RUN chmod 700 /usr/bin/python3.9 
WORKDIR /app/client

COPY client/package.json client/package-lock.json ./
# SheetJS is a direct tarball dependency pinned by URL and integrity in the lockfile.
RUN npm ci --allow-remote=root

COPY client/ ./

ARG VITE_APP_VERSION=local
ENV VITE_APP_VERSION=${VITE_APP_VERSION}

RUN npm run build

# -----------------------------------------------------------------------------
# Stage 2: runtime — Apache only + static assets. No Node/npm/node_modules,
# so registry scanners do not see webpack/tar/xlsx package paths at runtime.
# -----------------------------------------------------------------------------
FROM public.ecr.aws/amazonlinux/amazonlinux:2023

RUN dnf -y update \
    && dnf -y install \
    httpd \
    && dnf clean all 

# Remove Python 3.9 and its dependents (including dnf/yum) after all package installs.
RUN dnf -y --setopt=protected_packages= --setopt=clean_requirements_on_remove=False remove python3

COPY --from=builder /app/client/build/ /var/www/html/

COPY docker/httpd-cedcd.conf /etc/httpd/conf.d/httpd-cedcd.conf

RUN ln -sf /dev/stdout /var/log/httpd/access_log \
    && ln -sf /dev/stderr /var/log/httpd/error_log

EXPOSE 80
EXPOSE 443

ENV SERVER_TIMEOUT=900

CMD rm -rf /run/httpd/* /tmp/httpd* \
    && exec /usr/sbin/httpd -DFOREGROUND
