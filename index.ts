import * as k8s from "@pulumi/kubernetes";
import * as pulumi from "@pulumi/pulumi";
import { createGuestbookDashboard } from "./dashboard";

const config = new pulumi.Config();
const isMinikube = config.getBoolean("isMinikube");


// REDIS LEADER

const redisLeaderLabels = { app: "redis-leader" };
const redisLeaderDeployment = new k8s.apps.v1.Deployment("redis-leader", {
    spec: {
        selector: { matchLabels: redisLeaderLabels },
        template: {
            metadata: { labels: redisLeaderLabels },
            spec: {
                containers: [{
                    name: "redis-leader",
                    image: "redis",
                    resources: { requests: { cpu: "100m", memory: "100Mi" } },
                    ports: [{ containerPort: 6379 }],
                }],
            },
        },
    },
});

const redisLeaderService = new k8s.core.v1.Service("redis-leader", {
    metadata: {
        name: "redis-leader",
        labels: redisLeaderDeployment.metadata.labels,
    },
    spec: {
        ports: [{ port: 6379, targetPort: 6379 }],
        selector: redisLeaderDeployment.spec.template.metadata.labels,
    },
});

// REDIS REPLICA

const redisReplicaLabels = { app: "redis-replica" };
const redisReplicaDeployment = new k8s.apps.v1.Deployment("redis-replica", {
    spec: {
        selector: { matchLabels: redisReplicaLabels },
        template: {
            metadata: { labels: redisReplicaLabels },
            spec: {
                containers: [{
                    name: "replica",
                    image: "pulumi/guestbook-redis-replica",
                    resources: { requests: { cpu: "100m", memory: "100Mi" } },
                    env: [{ name: "GET_HOSTS_FROM", value: "dns" }],
                    ports: [{ containerPort: 6379 }],
                }],
            },
        },
    },
});

const redisReplicaService = new k8s.core.v1.Service("redis-replica", {
    metadata: {
        name: "redis-replica",
        labels: redisReplicaDeployment.metadata.labels,
    },
    spec: {
        ports: [{ port: 6379, targetPort: 6379 }],
        selector: redisReplicaDeployment.spec.template.metadata.labels,
    },
});


// FRONTEND

const frontendLabels = { app: "frontend" };
const frontendDeployment = new k8s.apps.v1.Deployment("frontend", {
    spec: {
        selector: { matchLabels: frontendLabels },
        replicas: 3,
        template: {
            metadata: {
                labels: frontendLabels,
                annotations: {
                    // Prometheus will scrape metrics from this pod
                    "prometheus.io/scrape": "true",
                    "prometheus.io/port": "80",
                    "prometheus.io/path": "/",
                },
            },
            spec: {
                containers: [{
                    name: "frontend",
                    image: "pulumi/guestbook-php-redis",
                    resources: { requests: { cpu: "100m", memory: "100Mi" } },
                    env: [{ name: "GET_HOSTS_FROM", value: "dns" }],
                    ports: [{ containerPort: 80 }],
                }],
            },
        },
    },
});

const frontendService = new k8s.core.v1.Service("frontend", {
    metadata: {
        labels: frontendDeployment.metadata.labels,
        name: "frontend",
        annotations: {
            "prometheus.io/scrape": "true",
            "prometheus.io/port": "80",
        },
    },
    spec: {
        type: isMinikube ? "ClusterIP" : "NodePort",
        ports: [{ port: 80, targetPort: 80 }],
        selector: frontendDeployment.spec.template.metadata.labels,
    },
});

// MONITORING NAMESPACE

const monitoringNamespace = new k8s.core.v1.Namespace("monitoring", {
    metadata: { name: "monitoring" },
});

// PROMETHEUS + GRAFANA  

const monitoring = new k8s.helm.v3.Release("kube-prometheus-stack", {
    chart: "kube-prometheus-stack",
    version: "61.3.2",
    namespace: "monitoring",
    repositoryOpts: {
        repo: "https://prometheus-community.github.io/helm-charts",
    },
    values: {
        grafana: {
            enabled: true,
            adminPassword: "admin123",
            service: {
                type: "NodePort",
                nodePort: 32000,
            },
        },
        prometheus: {
            prometheusSpec: {
                // Scrape all pods with prometheus.io/scrape annotation
                podMonitorSelectorNilUsesHelmValues: false,
                serviceMonitorSelectorNilUsesHelmValues: false,
                additionalScrapeConfigs: [
                    {
                        job_name: "guestbook-frontend",
                        kubernetes_sd_configs: [{
                            role: "pod",
                            namespaces: { names: ["default"] },
                        }],
                        relabel_configs: [
                            {
                                source_labels: ["__meta_kubernetes_pod_annotation_prometheus_io_scrape"],
                                action: "keep",
                                regex: "true",
                            },
                            {
                                source_labels: ["__meta_kubernetes_pod_annotation_prometheus_io_path"],
                                action: "replace",
                                target_label: "__metrics_path__",
                                regex: "(.+)",
                            },
                            {
                                source_labels: ["__address__", "__meta_kubernetes_pod_annotation_prometheus_io_port"],
                                action: "replace",
                                regex: "([^:]+)(?::\\d+)?;(\\d+)",
                                replacement: "$1:$2",
                                target_label: "__address__",
                            },
                            {
                                action: "labelmap",
                                regex: "__meta_kubernetes_pod_label_(.+)",
                            },
                            {
                                source_labels: ["__meta_kubernetes_namespace"],
                                action: "replace",
                                target_label: "kubernetes_namespace",
                            },
                            {
                                source_labels: ["__meta_kubernetes_pod_name"],
                                action: "replace",
                                target_label: "kubernetes_pod_name",
                            },
                        ],
                    },
                ],
            },
        },
        alertmanager: {
            enabled: false, // keeping it simple, not needed for this exercise
        },
    },
}, { dependsOn: monitoringNamespace });


// OUTPUTS

export let frontendIp: pulumi.Output<string>;
if (isMinikube) {
    frontendIp = frontendService.spec.clusterIP;
} else {
    frontendIp = frontendService.spec.apply(s => 
        `Access frontend via: kubectl port-forward svc/frontend 8080:80`
    );
}

export const grafanaUrl = pulumi.output("http://localhost:32000");
export const grafanaUser = pulumi.output("admin");
export const grafanaPassword = pulumi.output("admin123");
export const grafanaNote = pulumi.output(
    "Run: kubectl port-forward -n monitoring svc/kube-prometheus-stack-grafana 32000:80"
);

// Stretch goal
const dashboard = createGuestbookDashboard("monitoring");