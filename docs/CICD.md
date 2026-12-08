# CI/CD Pipeline 說明

## 流程

分支合併 (push) 到 `main` 時自動執行 `.github/workflows/pipeline.yml`：

| 階段 | 執行位置 | 內容 | 失敗是否擋上線 |
|---|---|---|---|
| Static Analysis | GitHub 雲端 runner | Semgrep、Hadolint、Biome、k8s manifest 驗證 (kustomize + kubeconform) | Semgrep ERROR、manifest 錯誤會擋 |
| Unit Test | GitHub 雲端 runner | pytest (`tests/`) | 會擋 |
| CodeQL | GitHub 雲端 runner | Python / JavaScript 靜態安全分析 | 只出報告 (Security 分頁) |
| FOSSA | GitHub 雲端 runner | 授權與供應鏈掃描 | 只出報告 |
| Build | GitHub 雲端 runner | build backend / judge-worker / frontend，推到 GHCR | 會擋 |
| Test on k3s | cicd-test VM (self-hosted runner `k3s-test`) | Syft SBOM + Grype、部署到臨時 namespace、smoke test、判題機網路隔離檢查、OWASP ZAP baseline | Grype (可修補的 Critical)、部署、smoke、ZAP FAIL 會擋 |
| Deploy to Production | 正式 VM (self-hosted runner `k3s-prod`) | 部署到 `pangolin` namespace、smoke test，失敗自動 rollback | — |

## 目錄

```
.github/workflows/pipeline.yml   CI/CD 流程
k8s/base/                        共用 manifests (db、backend、judge-worker、frontend、NetworkPolicy)
k8s/overlays/test/               測試環境 (臨時 namespace、假的 secrets、不下載 AI 模型)
k8s/overlays/prod/               正式環境 (Ingress、pgAdmin、COOKIE_SECURE=true)
tests/                           pytest 單元測試
tests/smoke/                     部署後在 pod 內執行的 smoke test
```

## GitHub 設定

**Secrets** (Settings → Secrets and variables → Actions → Secrets)

| 名稱 | 用途 |
|---|---|
| `FOSSA_API_KEY` | FOSSA 掃描 (沒設定會略過) |
| `PROD_DB_PASSWORD` | 正式資料庫密碼 (只在第一次初始化時生效，之後不要改) |
| `OPENAI_API_KEY` | 正式環境 OpenAI |
| `BACKUP_PASSWORD` | 備份功能密碼 |
| `SMTP_PASSWORD` | Gmail 應用程式密碼 |
| `PGADMIN_PASSWORD` | pgAdmin 登入密碼 |

**Variables**

| 名稱 | 用途 |
|---|---|
| `PROD_DEPLOY_ENABLED` | 設為 `true` 才會執行正式部署 |
| `SMTP_USER` | (選填) 預設 `pancodeling@gmail.com` |
| `PGADMIN_EMAIL` | (選填) 預設 `admin@pangolin.com` |

## 常用指令 (在 VM 上)

```bash
kubectl get ns | grep ci-                 # 看有沒有殘留的測試 namespace
kubectl -n pangolin get pods              # 正式環境狀態
kubectl -n pangolin logs deploy/backend   # 看 backend log
kubectl -n pangolin rollout undo deploy/backend   # 手動回滾
```
