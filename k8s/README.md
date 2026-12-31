# AlgoScope — AWS Kubernetes Deployment Guide

> **Stack:** EKS (Kubernetes) · ECR (Container Registry) · RDS PostgreSQL / Neon · ALB Ingress · GitHub Actions CI/CD

---

## Architecture Overview

```text
                    Internet
                       │
              [Route 53 / DNS]
                       │
         [AWS Application Load Balancer]
        (ALB Ingress, HTTPS, WAF optional)
                       │
         Kubernetes Cluster (EKS)
         Namespace: algolens
         ┌─────────────────────────────────────────────┐
         │                                             │
         │  [Service: algolens-service (ClusterIP)]    │
         │               │                             │
         │               ▼                             │
         │  [Deployment: algolens-deployment]          │
         │   Replicas: 2–6 (HPA auto-scales)           │
         │   ┌────────────────────────────────────┐    │
         │   │ Pod: algolens-xxxx                 │    │
         │   │  • Non-root UID 1000               │    │
         │   │  • readOnlyRootFilesystem          │    │
         │   │  • ALL capabilities dropped        │    │
         │   │  • Seccomp: RuntimeDefault         │    │
         │   └────────────────────────────────────┘    │
         │                                             │
         │  [Deployment: algolens-java-worker]         │
         │   (Isolated execution sandbox, no secrets)  │
         │   NetworkPolicy: no internet egress         │
         │                                             │
         │  [ConfigMap: algolens-config]               │
         │  [Secret: algolens-secrets]  ←── AWS Secrets Manager (optional)
         │  [HPA: algolens-hpa]                        │
         └─────────────────────────────────────────────┘
                       │
           [RDS PostgreSQL / Neon / Aurora]
           (External — not inside cluster)
```

---

## Directory Structure

```text
k8s/base/
├── namespace.yaml          Creates 'algolens' isolated namespace
├── configmap.yaml          Non-sensitive config (NODE_ENV, Gemini limits, SMTP host)
├── secret.template.yaml    Secret reference template — NEVER commit real values
├── deployment.yaml         Hardened main app pod (2 replicas, RollingUpdate)
├── service.yaml            ClusterIP service on port 5000
├── worker-deployment.yaml  Isolated Java trace worker pod
├── worker-service.yaml     ClusterIP service for worker on port 5050
├── networkpolicy.yaml      Worker egress isolation policy
├── hpa.yaml                HorizontalPodAutoscaler (CPU 60% / Memory 75%)
├── pvc.yaml                EBS PVC (gp2/gp3) — for file uploads if needed
└── kustomization.yaml      Shared workloads and services
k8s/overlays/
├── aws/                    ALB ingress and ECR images
└── self-hosted/            Nginx ingress, cert-manager issuer, and Docker Hub images
```

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| `kubectl` | v1.28+ | Cluster management |
| `aws` CLI | v2 | AWS authentication |
| `kustomize` | v5+ | Manifest rendering |
| `docker` | v25+ | Local image builds |
| EKS Cluster | K8s 1.28+ | Target cluster |
| AWS Load Balancer Controller | v2.7+ | ALB Ingress provisioning |
| EKS Metrics Server | latest | HPA auto-scaling |

---

## Step-by-Step AWS Deployment

### Step 1 — Create ECR Repositories

```bash
AWS_REGION=ap-south-1          # change to your region
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

aws ecr create-repository --repository-name algolens         --region $AWS_REGION
aws ecr create-repository --repository-name algolens-worker  --region $AWS_REGION
```

### Step 2 — Create EKS Cluster (if not existing)

```bash
# Using eksctl (easiest)
eksctl create cluster \
  --name algolens-cluster \
  --region $AWS_REGION \
  --node-type t3.medium \
  --nodes 2 \
  --nodes-min 2 \
  --nodes-max 5 \
  --managed
```

> [!TIP]
> `t3.medium` (2 vCPU, 4 GB) is sufficient to start. Use `t3.large` if you enable the Java trace worker.

### Step 3 — Install AWS Load Balancer Controller

```bash
# 1. Create IAM OIDC provider for the cluster
eksctl utils associate-iam-oidc-provider \
  --region $AWS_REGION --cluster algolens-cluster --approve

# 2. Download the IAM policy
curl -O https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/main/docs/install/iam_policy.json

# 3. Create IAM policy
aws iam create-policy \
  --policy-name AWSLoadBalancerControllerIAMPolicy \
  --policy-document file://iam_policy.json

# 4. Create service account
eksctl create iamserviceaccount \
  --cluster algolens-cluster \
  --namespace kube-system \
  --name aws-load-balancer-controller \
  --attach-policy-arn arn:aws:iam::${AWS_ACCOUNT_ID}:policy/AWSLoadBalancerControllerIAMPolicy \
  --override-existing-serviceaccounts \
  --approve

# 5. Install via Helm
helm repo add eks https://aws.github.io/eks-charts
helm repo update
helm install aws-load-balancer-controller eks/aws-load-balancer-controller \
  -n kube-system \
  --set clusterName=algolens-cluster \
  --set serviceAccount.create=false \
  --set serviceAccount.name=aws-load-balancer-controller
```

### Step 4 — Install Metrics Server (for HPA)

```bash
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
```

### Step 5 — Set Up GitHub Actions OIDC (no long-lived keys)

```bash
# Create IAM role that GitHub Actions can assume via OIDC
# Replace GITHUB_ORG/REPO with your actual GitHub org/repo name
aws iam create-role \
  --role-name AlgoScopeGitHubActionsRole \
  --assume-role-policy-document '{
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Principal": {"Federated": "arn:aws:iam::'$AWS_ACCOUNT_ID':oidc-provider/token.actions.githubusercontent.com"},
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {"token.actions.githubusercontent.com:aud": "sts.amazonaws.com"},
        "StringLike":  {"token.actions.githubusercontent.com:sub": "repo:GITHUB_ORG/REPO:*"}
      }
    }]
  }'

# Attach ECR push + EKS deploy permissions
aws iam attach-role-policy \
  --role-name AlgoScopeGitHubActionsRole \
  --policy-arn arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryPowerUser

# For EKS deploy, also add the role to EKS aws-auth ConfigMap:
eksctl create iamidentitymapping \
  --cluster algolens-cluster \
  --region $AWS_REGION \
  --arn arn:aws:iam::${AWS_ACCOUNT_ID}:role/AlgoScopeGitHubActionsRole \
  --username github-actions \
  --group system:masters
```

### Step 6 — Set GitHub Secrets

In your GitHub repository → **Settings → Secrets → Actions**, add:

| Secret Name | Value |
|-------------|-------|
| `AWS_ACCOUNT_ID` | Your 12-digit AWS account ID |
| `AWS_REGION` | e.g. `ap-south-1` |
| `EKS_CLUSTER_NAME` | `algolens-cluster` |
| `AWS_ROLE_ARN` | `arn:aws:iam::<ID>:role/AlgoScopeGitHubActionsRole` |

### Step 7 — Create Kubernetes Namespace and Secrets

```bash
# Update kubeconfig
aws eks update-kubeconfig --region $AWS_REGION --name algolens-cluster

# Apply namespace first
kubectl apply -f k8s/base/namespace.yaml

# Create the secret (replace all REPLACE_ values)
kubectl create secret generic algolens-secrets \
  --namespace algolens \
  --from-literal=JWT_SECRET="$(openssl rand -base64 48)" \
  --from-literal=DATABASE_URL="postgresql://user:pass@your-rds.rds.amazonaws.com:5432/algolens?sslmode=require" \
  --from-literal=GEMINI_API_KEY="" \
  --from-literal=GOOGLE_CLIENT_ID="" \
  --from-literal=GOOGLE_CLIENT_SECRET="" \
  --from-literal=GOOGLE_REDIRECT_URI="https://app.example.test/api/auth/google/callback" \
  --from-literal=SMTP_HOST="" \
  --from-literal=SMTP_USER="" \
  --from-literal=SMTP_PASS=""
```

> [!CAUTION]
> Never store real secret values in `secret.template.yaml` or commit them to Git. Use `kubectl create secret` imperatively, or use **AWS Secrets Manager + External Secrets Operator** for GitOps-safe secret management.

### Step 8 — Update Domain and ACM Cert in ingress.yaml

Edit `k8s/overlays/aws/ingress.yaml` and replace:
- `<YOUR_DOMAIN>` → your actual domain (e.g. `app.example.test`)
- `<ACM_CERT_ARN>` → your ACM certificate ARN

```bash
# Request a free ACM certificate (requires DNS validation)
aws acm request-certificate \
  --domain-name app.example.test \
  --validation-method DNS \
  --region $AWS_REGION
```

### Step 9 — Deploy via CI/CD (Recommended)

Push to `main` branch — GitHub Actions will automatically:
1. Run all tests
2. Build both Docker images
3. Run Trivy security scan (blocks on CRITICAL/HIGH CVEs)
4. Push images to ECR with immutable `sha-<commit>` tags
5. Apply Kustomize manifests to EKS
6. Wait for `RollingUpdate` rollout to complete

### Step 10 — Manual Deploy (alternative)

```bash
IMAGE_TAG=sha-$(git rev-parse --short HEAD)
ECR="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

# Build and push
aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin $ECR
docker build -t "$ECR/algolens:$IMAGE_TAG" .
docker build -f Dockerfile.worker -t "$ECR/algolens-worker:$IMAGE_TAG" .
docker push $ECR/algolens:$IMAGE_TAG
docker push $ECR/algolens-worker:$IMAGE_TAG

# Update kustomize image tags and deploy
cd k8s/overlays/aws
kustomize edit set image \
  "algolens=$ECR/algolens:$IMAGE_TAG" \
  "algolens-java-worker=$ECR/algolens-worker:$IMAGE_TAG"
cd ../../..
kubectl apply -k k8s/overlays/aws
kubectl rollout status deployment/algolens-deployment -n algolens --timeout=180s
```

---

## Database (RDS PostgreSQL)

```bash
# Create RDS PostgreSQL instance (Free Tier eligible: db.t3.micro)
aws rds create-db-instance \
  --db-instance-identifier algolens-db \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --engine-version 16 \
  --master-username algolens \
  --master-user-password "$(openssl rand -base64 24)" \
  --allocated-storage 20 \
  --storage-type gp2 \
  --no-publicly-accessible \
  --vpc-security-group-ids <YOUR_SG_ID> \
  --db-name algolens \
  --region $AWS_REGION
```

> [!IMPORTANT]
> Place RDS in the same VPC as EKS. Allow the EKS application to connect on port 5432. Set `DB_SSL=true`, mount the RDS CA bundle, and include its container path as `sslrootcert` in `DATABASE_URL` for certificate and hostname verification.

---

## Verifying the Deployment

```bash
# Check all resources
kubectl get all,hpa,ingress,pvc -n algolens

# Stream logs
kubectl logs -l app.kubernetes.io/name=algolens -n algolens -f

# Get ALB DNS name (use this in Route 53 CNAME)
kubectl get ingress algolens-ingress -n algolens -o jsonpath='{.status.loadBalancer.ingress[0].hostname}'

# Roll back to previous release
kubectl rollout undo deployment/algolens-deployment -n algolens
```

---

## Cost Estimate (ap-south-1 / Mumbai)

| Resource | Spec | ~Monthly Cost |
|----------|------|---------------|
| EKS Cluster | Control plane | \$73 |
| EC2 Nodes | 2× t3.medium | ~\$30 |
| RDS PostgreSQL | db.t3.micro, 20GB gp2 | ~\$15 |
| ALB | per hour + LCU | ~\$20 |
| ECR | <10 GB storage | ~\$1 |
| **Total** | | **~\$139/mo** |

> [!TIP]
> Use **Neon** (serverless Postgres, free tier) instead of RDS to cut ~\$15/mo and eliminate the RDS setup entirely. Just set `DATABASE_URL` to the Neon connection string.

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Pod `CrashLoopBackOff` | Missing `algolens-secrets` or bad `DATABASE_URL` | `kubectl describe pod -n algolens` |
| Ingress has no `ADDRESS` | ALB Controller not installed / wrong subnet tags | Check ALB Controller logs in `kube-system` |
| HPA `<unknown>` metrics | Metrics Server not installed | Apply Metrics Server manifest |
| `ImagePullBackOff` | ECR image not pushed / wrong region | Check ECR repo and image tag in kustomization |
| 503 from ALB | Health check path wrong or pod not ready | Verify `/api/health` returns 200 |
