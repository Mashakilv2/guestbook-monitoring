# Guestbook Monitoring with Pulumi, Prometheus & Grafana

This project extends the Pulumi Kubernetes Guestbook example by adding a full monitoring stack using Prometheus and Grafana, deployed via Pulumi TypeScript.

## What's included

- Redis leader + replica
- PHP Guestbook frontend (3 replicas)
- Prometheus + Grafana via kube-prometheus-stack Helm chart
- Prometheus configured to scrape Guestbook frontend pods
- Pulumi stack outputs for Grafana access details

## Prerequisites

- kind cluster running
- kubectl configured
- Pulumi CLI installed
- Node.js 18+

## Deploy

```bash
npm install
pulumi login --local
pulumi stack init dev
pulumi config set isMinikube false
pulumi up
```

## Access Grafana

Run the port-forward:

```bash
kubectl port-forward -n monitoring svc/kube-prometheus-stack-grafana 3000:80
```

Then open http://localhost:3000

- **Username:** admin
- **Password:** admin123

## Access Prometheus

```bash
kubectl port-forward -n monitoring svc/prometheus-operated 9090:9090
```

Then open http://localhost:9090

## Verify Guestbook metrics are being scraped

1. Open Prometheus at http://localhost:9090
2. Go to Status → Targets
3. Look for the `guestbook-frontend` job
4. You should see all 3 frontend pods listed and being scraped

The frontend pods are annotated with:
```yaml
prometheus.io/scrape: "true"
prometheus.io/port: "80"
```

This tells Prometheus to automatically discover and scrape them.

## Pulumi Stack Outputs

After deploying, Pulumi outputs:

| Output | Value |
|---|---|
| grafanaUrl | http://localhost:3000 |
| grafanaUser | admin |
| grafanaPassword | admin123 |
| grafanaNote | port-forward command to access Grafana |

## Tear down

```bash
pulumi destroy
```

## Grafana Dashboard (Stretch Goal)

A custom dashboard called **"Guestbook Application Metrics"** is automatically provisioned via a ConfigMap (see `dashboard.ts`).

To view it:

1. Open Grafana at http://localhost:3000
2. Go to Dashboards
3. Open **Guestbook Application Metrics**

It includes four panels:
- Frontend Pod CPU Usage
- Frontend Pod Memory Usage
- Pod Restarts
- Frontend Network Traffic

All panels are scoped to the `default` namespace and filtered to `frontend-*` pods.