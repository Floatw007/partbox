# PartBox · 嵌入式元器件智能收录系统

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![SQLite](https://img.shields.io/badge/SQLite-WAL-003B57?logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Single_Container-2496ED?logo=docker&logoColor=white)

> 专为嵌入式硬件工程师打造的个人/小团队元器件库存管家：支持**手机扫码拍照实时同步**、**嘉立创商城与淘宝购买清单 AI 自动解析入库**、**9大硬件分类 + 独立封装检索**，以及**自由标签式库位随时定义与改名**。

---

## 核心工作流架构

```mermaid
flowchart LR
    subgraph Input["多渠道元器件采集"]
        A1["手机扫码免密拍照<br/>(纸质发货单 / 多包静电袋标签合拍)"]
        A2["电脑粘贴 / 上传截图<br/>(立创商城 / 淘宝订单清单)"]
        A3["快捷手动录入<br/>(常用封装胶囊一键点选)"]
    end

    subgraph AI["多模态视觉解析与查重"]
        B1["浏览器端 Canvas 高清压缩"]
        B2["多模态大模型 API 解析<br/>(自动拆解型号/参数/封装/C编号/整包数量)"]
        B3["智能库存防重比对<br/>(优先匹配 C编号，其次匹配 型号+封装)"]
    end

    subgraph Workbench["核对归位与库存管理"]
        C1["入库核对工作台<br/>(老器件提示原库位并累加 / 新器件批量设库位)"]
        C2["SQLite 单文件持久化<br/>(9大分类 + 自由库位标签 + 库存变动流水)"]
    end

    A1 --> B1 --> B2
    A2 --> B1
    B2 --> B3 --> C1 --> C2
    A3 --> C2
```

---

## 核心特性

### 1. 手机扫码当“无线拍照枪” + 订单截图 AI 入库
- **跨屏实时同步**：电脑端点击 **「手机扫码拍照同步」** 生成安全配对二维码；手机扫码免密拉起后置摄像头，拍立创纸质发货单或**把 4~6 包立创防静电袋贴纸平铺合拍**，手机上放大预览确认清晰后一键同步回电脑大屏自动触发 AI 解析。
- **立创 & 淘宝专项清洗**：
  - 自动提取立创 `Cxxxxxx` 编号（列表内点击一键跳转立创商城查看 Datasheet 数据手册与引脚图）。
  - 自动剔除淘宝营销冗余词，并自动完成**整包数量换算**（例如淘宝标题 `100只/包 × 2` 自动换算为 `200` 个入库）。
- **老器件自动“指路归位”**：二次复购同款元器件时，核对台自动高亮提示 **“库内已有 · 原库位：[xxx] · 现存 xx 个”**，拆快递归位无需翻箱倒柜。

### 2. 嵌入式 9 大分类体系 + 独立封装维度
封装（`0402`、`0603`、`0805`、`SOT-23`、`LQFP-48`、`模块` 等）作为独立字段存储，不与分类耦合，支持空格分隔多关键词秒搜（如 `0603 10k`、`LDO 3.3V SOT-23`、`C8734`）：

| 一级分类 | 二级子类覆盖范围 |
| :--- | :--- |
| **1. 阻容感（无源器件）** | 电阻、电容、电感、磁珠/滤波器、电位器/可调阻容 |
| **2. 分立半导体** | 二极管、三极管、MOS管、TVS/ESD保护管、可控硅/IGBT |
| **3. 集成电路 (IC)** | 主控芯片、电源管理、接口通信、模拟信号、存储器、驱动芯片、逻辑/时钟 |
| **4. 晶振与射频** | 无源晶振、有源晶振、天线/射频器件 |
| **5. 连接器与接插件** | 排针/排母、板对线连接器、板对板/FPC、外部接口(USB/网口等)、接线端子/卡座 |
| **6. 光电与传感器** | 发光/光电器件、显示屏/数码管、传感器IC |
| **7. 机电、开关与保护** | 开关/按键/编码器、继电器/蜂鸣器、过流/过压保护(保险丝等) |
| **8. 模块与开发板** | 核心板/开发板、无线通信模组、电源模块、传感器/功能模块、调试器/烧录工具 |
| **9. 线材、结构与辅料** | 连接线材、铜柱/螺丝紧固件、散热/电池电源、焊接辅料/洞洞板 |

### 3. 自由标签式库位系统
- **即输即建**：入库或列表页点击库位徽章，直接输入任意库位名称（如 `0603阻容本-P05`、`1号24格盒-A3`）即可自动创建并绑定。
- **全局重命名与合并**：在「库位标签管理」页重命名标签，名下所有元器件自动同步；支持将两个库位一键合并或清理空标签。

### 4. 公网部署安全与轻量架构
- **单容器 / 低内存占用**：`FastAPI + SQLite (WAL) + React` 架构，运行内存仅约 `40MB`，1核2G 轻量云服务器即可流畅承载。
- **密钥后端隔离**：管理员访问密码采用 `PBKDF2-HMAC-SHA256` 哈希 + JWT 鉴权；多模态大模型 `API Key` 仅保存在服务器后端数据库，前端浏览器完全不可见。
- **广泛兼容主流视觉大模型**：内置 **OpenCode Go (`deepseek-v4.1-flash` / `qwen3.8-max` / `kimi-k3`)**、**DeepSeek 官方 (`deepseek-flash`)**、**阿里云百炼 (`qwen-vl-max`)**、**硅基流动**、**Google Gemini** 等一键预设。

---

## 环境依赖矩阵

| 组件 | 版本要求 | 用途 |
| :--- | :--- | :--- |
| **Python** | `3.10+` | FastAPI 后端、SQLite 数据库与视觉解析服务 |
| **Node.js** | `20+` *(仅开发/构建前端时需要)* | 编译 React + Vite + Tailwind CSS 前端静态资源 |
| **Docker** | `24+` *(可选，推荐云端部署)* | 单容器多阶段构建与一键持久化运行 |

---

## 快速启动与部署指南

### 方式一：Docker Compose 云服务器一键部署（推荐）

```bash
git clone https://github.com/Floatw007/partbox.git
cd partbox

# 修改 docker-compose.yml 中的初始管理员密码 ADMIN_PASSWORD
docker compose up -d --build
```

启动后浏览器访问 `http://<服务器IP>:8000` 即可使用。所有库存与设置数据均持久化在 `./data/partbox.db` 单文件中，日常备份只需复制 `./data` 目录或在网页「系统设置」一键导出 Excel CSV / JSON。

### 方式二：原生 Python + Systemd 极轻量部署（适合内存紧张的服务器）

```bash
# 1. 本地或服务器构建前端静态包
cd frontend && npm install && npm run build && cd ..

# 2. 创建 Python 虚拟环境并安装后端依赖
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# 3. 启动单端口服务（FastAPI 自动托管 frontend/dist 静态资源）
ADMIN_PASSWORD="YourStrongPassword" .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 方式三：Windows 本地快速运行

1. 首次构建前端：`cd frontend && npm install && npm run build`
2. 安装后端依赖：`cd backend && python -m venv .venv && .venv\Scripts\pip install -r requirements.txt`
3. 双击根目录 `start_local.bat`，浏览器打开 `http://127.0.0.1:8000`（默认初始密码：`admin123`）。

---

## 自动化测试运行方式

仓库内置端到端接口测试套件（覆盖鉴权、9大分类元数据、自由库位重命名联动、订单查重合并入库、手机扫码配对状态机及 CSV 导出，使用独立临时数据库，不影响正式数据）：

```bash
cd backend
python tests/test_api.py
```

---

## 常见问题 (FAQ)

1. **Q：支持哪些多模态大模型做拍照/截图识别？**
   - A：任何兼容 OpenAI `/chat/completions` `image_url` 视觉格式的服务均可，如 DeepSeek (`deepseek-flash` / `deepseek-v4.1-flash`)、通义千问 (`qwen-vl-max`)、Kimi (`kimi-k3`)、Google Gemini (`gemini-2.5-flash`) 等。系统针对 OpenCode Go 订阅网关已自动适配 `x-opencode-session` 路由头与思考链清洗。
2. **Q：Windows Excel 打开导出的 CSV 会乱码吗？**
   - A：不会。后端导出 CSV 时已自动写入 `UTF-8 BOM` 头，Windows Excel 双击可直接正常显示中文型号、参数与欧姆符号 (`Ω`)。
3. **Q：使用 Nginx 反向代理时上传手机实拍大图报 `413 Request Entity Too Large` 怎么办？**
   - A：前端已内置 Canvas 自动高清压缩（通常压缩至 `300KB` 左右）；若一次上传多张图，建议在 Nginx 配置中加入 `client_max_body_size 20M;`。
