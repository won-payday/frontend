pipeline {
    agent any
    options {
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 20, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '10'))
        skipDefaultCheckout(true)
    }
    environment {
        IMAGE_REPO = 'quipu1/won-payday'
        DEPLOY_SCRIPT = '/srv/project/infra/dev/runtime/deploy.sh'
    }
    stages {
        stage('Checkout') {
            steps {
                deleteDir()
                checkout([
                    $class: 'GitSCM',
                    branches: [[name: '*/develop']],
                    userRemoteConfigs: [[
                        url: 'https://github.com/won-payday/frontend.git',
                        credentialsId: 'github-pat'
                    ]]
                ])
                script {
                    env.GIT_SHA = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
                    env.IMAGE = "${env.IMAGE_REPO}:web-dev-${env.GIT_SHA}"
                }
                echo "Deploy source: ${env.GIT_SHA}"
            }
        }
        stage('Build & Test') {
            steps {
                sh 'test -f Dockerfile'
                sh 'docker build --platform linux/amd64 -t "$IMAGE" .'
            }
        }
        stage('Push Image') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub-pat',
                    usernameVariable: 'DOCKER_USER', passwordVariable: 'DOCKER_TOKEN')]) {
                    script {
                        env.IMAGE_DIGEST = sh(script: '''#!/usr/bin/env bash
set -euo pipefail
umask 077
DOCKER_CONFIG=$(mktemp -d)
export DOCKER_CONFIG
trap 'rm -rf -- "$DOCKER_CONFIG"' EXIT
push_log="$DOCKER_CONFIG/push.log"
printf '%s' "$DOCKER_TOKEN" |
    docker login --username "$DOCKER_USER" --password-stdin docker.io >&2
docker push "$IMAGE" | tee "$push_log" >&2
digest=$(awk -v tag="${IMAGE##*:}" '$1 == tag ":" && $2 == "digest:" && $4 == "size:" { print $3 }' "$push_log")
if [[ ! $digest =~ ^sha256:[a-f0-9]{64}$ ]]; then
    printf 'Expected one digest from the Docker Hub push.\\n' >&2
    exit 1
fi
image_ref="$IMAGE_REPO@$digest"
docker pull --platform linux/amd64 "$image_ref" >&2
printf '%s\\n' "$image_ref"
''', returnStdout: true).trim()
                    }
                }
            }
        }
        stage('Deploy DEV') {
            steps {
                sh 'bash "$DEPLOY_SCRIPT" web "$IMAGE_DIGEST"'
            }
        }
    }
    post {
        success { echo 'Frontend CI/CD completed successfully.' }
        failure { echo 'Frontend CI/CD failed. Check deployment and rollback logs.' }
    }
}
