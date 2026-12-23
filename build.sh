#!/bin/bash

image="27.71.230.215:5000/duypv98/lunar-calendar-events:latest"
env_file=".env.production.local"

if [ ! -f "$env_file" ]; then
  echo "File $env_file not found";
  exit 1
fi

if [[ $OSTYPE == 'darwin'* && $(uname -m) == 'arm64' ]]; then
  DOCKER_BUILDKIT=1 DOCKER_DEFAULT_PLATFORM=linux/amd64 docker build --no-cache -t "$image" . || exit 1
else
  docker build --no-cache -t "$image" . || exit 1
fi

docker push "$image" || exit 1

echo "Pushed $image"
docker system prune -f
