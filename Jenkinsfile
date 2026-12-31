// =========================================================================
// AlgoScope — Jenkins Declarative Pipeline
// =========================================================================
// Prerequisites (configure once in Jenkins):
//
//   Credentials (Manage Jenkins → Credentials → Global):
//     - ID: dockerhub-credentials  → Username/Password (Docker Hub login)
//     - ID: kubeconfig-self-hosted → Secret File   (your ~/.kube/config)
//     - ID: algolens-jwt-secret    → Secret Text   (openssl rand -base64 48)
//     - ID: algolens-database-url  → Secret Text   (postgresql://user:pass@host/db?sslmode=require)
//
//   Plugins required:
//     - Pipeline, Git, Docker Pipeline, Kubernetes CLI, Credentials Binding
//     - Provision a verified Trivy CLI on the build agent. Blue Ocean is optional.
//
//   Environment variables (Manage Jenkins → System → Global Properties):
//     DOCKER_REGISTRY   = docker.io/YOUR_DOCKERHUB_USERNAME
//     K8S_NAMESPACE     = algolens
//
// =========================================================================

pipeline {
    agent any

    // ---------------------------------------------------------------------------
    // Global environment — override via Jenkins UI or pipeline parameters
    // ---------------------------------------------------------------------------
    environment {
        // Docker Hub: change to your Docker Hub username
        DOCKER_REGISTRY   = "${env.DOCKER_REGISTRY ?: 'docker.io/algolens'}"
        APP_IMAGE         = "${DOCKER_REGISTRY}/algolens"
        WORKER_IMAGE      = "${DOCKER_REGISTRY}/algolens-worker"
        IMAGE_TAG         = "build-${BUILD_NUMBER}-${GIT_COMMIT[0..6]}"
        K8S_NAMESPACE     = "algolens"
        // Node.js version used in tools
        NODE_VERSION      = "22"
    }

    // ---------------------------------------------------------------------------
    // Build parameters (shown in Jenkins "Build with Parameters" UI)
    // ---------------------------------------------------------------------------
    parameters {
        booleanParam(
            name: 'SKIP_TESTS',
            defaultValue: false,
            description: 'Skip test suite for build-only runs'
        )
        booleanParam(
            name: 'SKIP_TRIVY',
            defaultValue: false,
            description: 'Skip Trivy for build-only runs'
        )
        booleanParam(
            name: 'DEPLOY',
            defaultValue: false,
            description: 'Deploy to Kubernetes after successful build and scan'
        )
        string(
            name: 'BRANCH',
            defaultValue: 'main',
            description: 'Branch to build'
        )
    }

    options {
        // Keep last 10 builds, discard older ones
        buildDiscarder(logRotator(numToKeepStr: '10'))
        // Fail if pipeline hangs for more than 30 minutes
        timeout(time: 30, unit: 'MINUTES')
        // Timestamps in console output
        timestamps()
        // Don't allow concurrent builds on same branch
        disableConcurrentBuilds()
    }

    // ---------------------------------------------------------------------------
    // Stages
    // ---------------------------------------------------------------------------
    stages {

        // -----------------------------------------------------------------------
        // Stage 1: Checkout
        // -----------------------------------------------------------------------
        stage('Checkout') {
            steps {
                script {
                    if (params.DEPLOY && (params.SKIP_TESTS || params.SKIP_TRIVY || params.BRANCH != 'main')) {
                        error('Deployments require main, the complete test suite, and the image vulnerability scan.')
                    }
                }
                checkout([
                    $class: 'GitSCM',
                    branches: [[name: "*/${params.BRANCH}"]],
                    userRemoteConfigs: [[url: scm.userRemoteConfigs[0].url]]
                ])
                script {
                    // Export short commit SHA for image tagging
                    env.GIT_SHORT = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
                    env.IMAGE_TAG = "sha-${env.GIT_SHORT}"
                    echo "Building commit: ${env.GIT_SHORT}"
                }
            }
        }

        // -----------------------------------------------------------------------
        // Stage 2: Install Dependencies
        // -----------------------------------------------------------------------
        stage('Install Dependencies') {
            steps {
                // Uses system Node.js or Jenkins NodeJS plugin
                sh 'node --version && npm --version'
                sh 'npm ci'
            }
        }

        // -----------------------------------------------------------------------
        // Stage 3: Test & Type-Check Gate
        // -----------------------------------------------------------------------
        stage('Test & Type-Check') {
            when {
                expression { return !params.SKIP_TESTS }
            }
            parallel {
                stage('Backend Tests') {
                    steps {
                        withEnv([
                            'NODE_ENV=test',
                            'JWT_SECRET=jenkins_ci_test_secret_32_chars_minimum!'
                        ]) {
                            sh 'npm run test:backend'
                        }
                    }
                }
                stage('Frontend Tests') {
                    steps {
                        sh 'npm run test:frontend'
                    }
                }
                stage('Type-Check') {
                    steps {
                        sh 'npm run typecheck'
                        sh 'npm audit --audit-level=high'
                    }
                }
            }
            post {
                always {
                    // Archive test results if JUnit XML is generated
                    junit allowEmptyResults: true, testResults: '**/test-results/**/*.xml'
                }
            }
        }

        // -----------------------------------------------------------------------
        // Stage 4: Production Build
        // -----------------------------------------------------------------------
        stage('Build') {
            steps {
                sh 'npm run build'
            }
            post {
                success {
                    echo "✅ Build succeeded — frontend/dist and backend/dist produced"
                }
            }
        }

        // -----------------------------------------------------------------------
        // Stage 5: Docker Build
        // -----------------------------------------------------------------------
        stage('Docker Build') {
            steps {
                script {
                    echo "Building images with tag: ${env.IMAGE_TAG}"
                    // Build main app image
                    sh """
                        docker build \
                          --build-arg BUILDKIT_INLINE_CACHE=1 \
                          --cache-from ${APP_IMAGE}:latest \
                          -t ${APP_IMAGE}:${env.IMAGE_TAG} \
                          -t ${APP_IMAGE}:latest \
                          -f Dockerfile .
                    """
                    // Build Java trace worker image
                    sh """
                        docker build \
                          --build-arg BUILDKIT_INLINE_CACHE=1 \
                          --cache-from ${WORKER_IMAGE}:latest \
                          -t ${WORKER_IMAGE}:${env.IMAGE_TAG} \
                          -t ${WORKER_IMAGE}:latest \
                          -f Dockerfile.worker .
                    """
                }
            }
        }

        // -----------------------------------------------------------------------
        // Stage 6: Security Scan (Trivy)
        // -----------------------------------------------------------------------
        stage('Security Scan') {
            when {
                expression { return !params.SKIP_TRIVY }
            }
            steps {
                script {
                    // Keep verification independent of mutable remote install scripts.
                    sh '''
                        trivy --version
                        trivy fs --scanners secret --exit-code 1 --skip-dirs node_modules --skip-dirs frontend/dist --skip-dirs backend/dist .
                    '''
                    // Scan app image — exit 1 on CRITICAL or HIGH CVEs (blocks deploy)
                    sh """
                        trivy image \
                          --exit-code 1 \
                          --ignore-unfixed \
                          --severity CRITICAL,HIGH \
                          --format table \
                          ${APP_IMAGE}:${env.IMAGE_TAG}
                    """
                    // Scan worker image
                    sh """
                        trivy image \
                          --exit-code 1 \
                          --ignore-unfixed \
                          --severity CRITICAL,HIGH \
                          --format table \
                          ${WORKER_IMAGE}:${env.IMAGE_TAG}
                    """
                }
            }
        }

        // -----------------------------------------------------------------------
        // Stage 7: Push to Docker Hub
        // -----------------------------------------------------------------------
        stage('Push Images') {
            when {
                branch 'main'
            }
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-credentials',
                    usernameVariable: 'DOCKER_USER',
                    passwordVariable: 'DOCKER_PASS'
                )]) {
                    sh 'echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin'
                    sh """
                        docker push ${APP_IMAGE}:${env.IMAGE_TAG}
                        docker push ${APP_IMAGE}:latest
                        docker push ${WORKER_IMAGE}:${env.IMAGE_TAG}
                        docker push ${WORKER_IMAGE}:latest
                    """
                }
            }
            post {
                always {
                    sh 'docker logout || true'
                }
            }
        }

        // -----------------------------------------------------------------------
        // Stage 8: Deploy to Kubernetes (self-hosted cluster)
        // -----------------------------------------------------------------------
        stage('Deploy to Kubernetes') {
            when {
                allOf {
                    branch 'main'
                    expression { return params.DEPLOY }
                }
            }
            steps {
                withCredentials([
                    file(credentialsId: 'kubeconfig-self-hosted', variable: 'KUBECONFIG')
                ]) {
                    script {
                        // Update kustomize image tags to this exact build
                        sh """
                            cd k8s/overlays/self-hosted
                            kustomize edit set image \
                              "algolens=${APP_IMAGE}:${env.IMAGE_TAG}" \
                              "algolens-java-worker=${WORKER_IMAGE}:${env.IMAGE_TAG}"
                            cd ../../..
                        """

                        // Dry-run first to catch manifest errors before touching cluster
                        sh "kubectl apply --dry-run=server -k k8s/overlays/self-hosted --namespace ${K8S_NAMESPACE}"

                        // Apply manifests
                        sh "kubectl apply -k k8s/overlays/self-hosted --namespace ${K8S_NAMESPACE}"

                        // Wait for rollout — timeout 3 minutes
                        sh """
                            kubectl rollout status deployment/algolens-deployment \
                              -n ${K8S_NAMESPACE} --timeout=180s
                            kubectl rollout status deployment/algolens-java-worker \
                              -n ${K8S_NAMESPACE} --timeout=120s
                        """

                        // Confirm pods are healthy
                        sh "kubectl get pods -n ${K8S_NAMESPACE}"
                    }
                }
            }
            post {
                failure {
                    withCredentials([file(credentialsId: 'kubeconfig-self-hosted', variable: 'KUBECONFIG')]) {
                        // Auto-rollback on deploy failure
                        sh """
                            echo "⚠️  Deploy failed — rolling back..."
                            kubectl rollout undo deployment/algolens-deployment -n ${K8S_NAMESPACE} || true
                            kubectl rollout undo deployment/algolens-java-worker -n ${K8S_NAMESPACE} || true
                        """                    }
                }
            }
        }
    }

    // ---------------------------------------------------------------------------
    // Post-pipeline notifications
    // ---------------------------------------------------------------------------
    post {
        success {
            echo """
            ✅ Pipeline PASSED
            Branch:    ${params.BRANCH}
            Commit:    ${env.GIT_SHORT}
            Image Tag: ${env.IMAGE_TAG}
            """
        }
        failure {
            echo "❌ Pipeline FAILED — check console output above"
            // Uncomment and configure for Slack/email notifications:
            // slackSend channel: '#algolens-deploys', color: 'danger',
            //   message: "❌ AlgoScope build #${BUILD_NUMBER} failed: ${BUILD_URL}"
        }
        always {
            // Clean up dangling Docker images to prevent disk fill on the agent
            sh 'docker image prune -f || true'
        }
    }
}
