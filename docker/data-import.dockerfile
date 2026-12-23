FROM public.ecr.aws/amazonlinux/amazonlinux:2023

RUN dnf -y update \
    && dnf -y install \
    nodejs24 \
    && dnf clean all

RUN mkdir -p /app/database

WORKDIR /app/database

COPY database/package.json database/package-lock.json ./

RUN npm ci --omit=dev \
    && rm -rf /usr/lib/nodejs24/lib/node_modules/npm /usr/bin/npm* /usr/bin/npx*

# Remove Python 3.9 and its dependents (including dnf/yum) after all package installs.
RUN dnf -y --setopt=protected_packages= --setopt=clean_requirements_on_remove=False remove python3

COPY database/ ./

CMD ["node", "import.js"]
