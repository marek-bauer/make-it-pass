FROM debian:bookworm-slim

ARG BUILDROOT_VERSION=2025.02.9
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        bc \
        bison \
        build-essential \
        ca-certificates \
        cpio \
        file \
        flex \
        git \
        gawk \
        gosu \
        libelf-dev \
        libncurses-dev \
        libssl-dev \
        patch \
        perl \
        python3 \
        rsync \
        unzip \
        wget \
        xz-utils \
    && rm -rf /var/lib/apt/lists/*

RUN git clone --depth 1 --branch "${BUILDROOT_VERSION}" \
    https://github.com/buildroot/buildroot.git /opt/buildroot

COPY container-entrypoint.sh /usr/local/bin/buildroot-entrypoint
RUN chmod 755 /usr/local/bin/buildroot-entrypoint

ENTRYPOINT ["/usr/local/bin/buildroot-entrypoint"]
