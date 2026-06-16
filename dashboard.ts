import * as k8s from "@pulumi/kubernetes";

export function createGuestbookDashboard(namespace: string) {
    const dashboardJson = JSON.stringify({
        title: "Guestbook Application Metrics",
        uid: "guestbook-dashboard",
        timezone: "browser",
        schemaVersion: 39,
        panels: [
            {
                id: 1,
                title: "Frontend Pod CPU Usage",
                type: "timeseries",
                gridPos: { x: 0, y: 0, w: 12, h: 8 },
                datasource: { type: "prometheus", uid: "prometheus" },
                targets: [{
                    expr: 'rate(container_cpu_usage_seconds_total{namespace="default", pod=~"frontend.*"}[5m])',
                    legendFormat: "{{pod}}",
                    refId: "A",
                }],
            },
            {
                id: 2,
                title: "Frontend Pod Memory Usage",
                type: "timeseries",
                gridPos: { x: 12, y: 0, w: 12, h: 8 },
                datasource: { type: "prometheus", uid: "prometheus" },
                targets: [{
                    expr: 'container_memory_usage_bytes{namespace="default", pod=~"frontend.*"}',
                    legendFormat: "{{pod}}",
                    refId: "A",
                }],
            },
            {
                id: 3,
                title: "Pod Restarts",
                type: "timeseries",
                gridPos: { x: 0, y: 8, w: 12, h: 8 },
                datasource: { type: "prometheus", uid: "prometheus" },
                targets: [{
                    expr: 'kube_pod_container_status_restarts_total{namespace="default"}',
                    legendFormat: "{{pod}}",
                    refId: "A",
                }],
            },
            {
                id: 4,
                title: "Frontend Network Traffic",
                type: "timeseries",
                gridPos: { x: 12, y: 8, w: 12, h: 8 },
                datasource: { type: "prometheus", uid: "prometheus" },
                targets: [{
                    expr: 'rate(container_network_receive_bytes_total{namespace="default", pod=~"frontend.*"}[5m])',
                    legendFormat: "{{pod}}",
                    refId: "A",
                }],
            },
        ],
    });

    const dashboardConfigMap = new k8s.core.v1.ConfigMap("guestbook-dashboard", {
        metadata: {
            name: "guestbook-dashboard",
            namespace: namespace,
            labels: {
                grafana_dashboard: "1",
            },
        },
        data: {
            "guestbook-dashboard.json": dashboardJson,
        },
    });

    return dashboardConfigMap;
}