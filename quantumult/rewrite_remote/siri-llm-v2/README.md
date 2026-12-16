# Siri 大模型 · Quantumult X V2

基于本仓库 V1（baby 1.6.2 + QX 适配），保留原订阅。V2 的内置 Gemini 对话、视觉智能、写作工具及面板测试连接使用 Google 原生 `generateContent`，以 `x-goog-api-key` 认证。支持系统提示词、多轮上下文、图片输入、绘图函数调用、过滤思考片段及错误提示。Gemini 生图沿用原生接口。其他服务商、模型列表查询（仍用兼容层）、自定义中转、账号及图片脚本逻辑不变。

## 安装

停用 V1（避免相同拦截规则冲突），在 QX 重写远程资源添加：

```text
https://raw.githubusercontent.com/jimmymitlavigne/PinkRules/master/quantumult/rewrite_remote/siri-llm-v2.conf
````

关闭资源解析器，开启重写和 MitM，信任自己生成的证书。打开 iOS 设置 → 千问 → 反馈与申诉，选择内置 Gemini、填写官方 AI Studio API Key、选择账号可用的文字模型与绘图模型，测试并保存。原 V1 配置键与会话缓存保持一致，无需迁移；不要同时开启两个版本。

## 验证与限制

V2 修改了实际发布的 request/web 两个脚本。发布前进行了 JS 语法检查及两个打包文件实际请求构造/响应解析函数的模拟断言（原生 URL、认证、系统提示、多轮、视觉输入、工具、其他服务商响应、安全拦截及空内容）。未调用真实 Google API，也未在 iPhone 真机测试。原生接口并不解决 Siri 未进入千问或重写未命中的问题。API Key 不应写入仓库。

## 构建与来源

`build-v2.mjs` 从 V1 的已打包脚本重建 V2；构建锚点对应 V1 提交 0a10749c8f6262dd8ffa21412408da942f098d99 中的脚本，V1 更新后需要重新审查。上游版权与第三方许可证保留。参见 [V1 文档](../siri-llm/README.md)、[Google Gemini Generate Content API](https://ai.google.dev/api/generate-content)。

## iOS 设置风格面板

V2 使用 iOS 设置式分组列表：模型、提示词、接管、设置四个栏目固定于底部（手机和宽屏均保留），初始显示概览，任一栏目左上角可返回概览。保存栏在底部导航上方，预留安全区域。采用系统浅色／深色、绿色开关及蓝色操作按钮，取消动态玻璃与外观折射设置。模型、测试、提示词、接管及保存草稿机制不变。`ios-style.mjs` 集成于 `build-v2.mjs`，用于复现面板样式。网页模仿 iOS 设置视觉而非系统原生应用；未在 iPhone Safari 真机验证。
