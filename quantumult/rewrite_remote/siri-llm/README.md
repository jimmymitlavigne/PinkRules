# Siri 大模型 · Quantumult X

通过 iOS 的 Siri 千问集成，把问答和追问交给自己选的模型。也支持画图、写作工具、视觉智能和账号名显示。设备需要已经可以使用 Siri 的千问服务。仅安装千问 App 不会增加系统集成。

## 安装

1. 在 Quantumult X 开启「重写」和「MitM」。安装并信任自己在 QX 中生成的证书。请勿使用来源不明的证书。
2. 在「重写」中添加远程资源，粘贴下面的订阅地址。使用原生格式，关闭资源解析器。若已安装同类规则，先停用旧规则。

```text
https://raw.githubusercontent.com/jimmymitlavigne/PinkRules/master/quantumult/rewrite_remote/siri-llm.conf
```

3. 更新资源并确认有 4 条重写规则和 3 个 MitM 主机名。打开 **iOS 设置 → 千问 → 反馈与申诉**，浏览器应显示「Siri 大模型」。若显示千问网页，先检查重写和证书，勿输入密钥。
4. 进入「模型设置」，选择服务商和模型，填入自己的 API 密钥，点「测试连接」并保存。使用 OpenAI 兼容中转时，按服务商说明填写地址（例如 `https://example.com/v1`）和模型名。
5. 对 Siri 说「问千问，用一句话解释彩虹」，在面板「概览」检查最近请求。画图需要另外配置支持画图的服务和模型。

手动编辑配置时，只需在现有的 `[rewrite_remote]` 段添加这一行，和上面的安装方式二选一。

```ini
https://raw.githubusercontent.com/jimmymitlavigne/PinkRules/master/quantumult/rewrite_remote/siri-llm.conf, tag=Siri 大模型, enabled=true
```

## 隐私和排查

- 问答、撰写、视觉智能和账号名默认开启，可在「接管」中单独调整。接管的文字或图片会发送给所选服务商，可能产生 API 费用。功能关闭、请求无法识别或脚本出现异常时，QX 会将原请求转发给千问。
- 密钥保存在 QX 的本地存储中，脚本也会缓存会话和图片。请只安装信任的脚本，勿把密钥写入订阅、仓库或日志。操作面板期间保持 QX 和重写开启，关闭面板后再停用。
- 面板链接会过期，请从系统设置重新进入。若看不到入口，请先确认系统提供千问集成。若面板能打开但请求没有记录，检查 Siri 流量是否经过 QX、脚本是否下载成功、是否有冲突规则。
- 此版通过模拟 QX 环境的自动化测试，未在 iPhone 上实测。真实设备的超时限制、大图存储及不同 iOS 版本的接口兼容性仍需验证。

## 来源与构建

基于 [baby (Yu9191) 的 siri-llm 1.6.2，由 githubdulong 备份](https://github.com/githubdulong/Script/tree/e4f002ae48fc294ad190370ae8eb2d819dad1d7e/BabyBackup/siri-llm) 和[上游说明](https://github.com/githubdulong/Script/blob/e4f002ae48fc294ad190370ae8eb2d819dad1d7e/BabyBackup/siri-llm/docs/USAGE.md)。保留上游 QX 支持，改用原生远程重写片段和本仓库的四个脚本。增加 UTF-8 字节请求处理、原始字节转发、设置写入失败提示及 QX 测试。

复现时用 Node.js 22 或更新版本，在上述提交的 `BabyBackup/siri-llm` 目录放入本目录的 `qx.patch` 和 `build-qx.mjs`，执行以下命令。若使用自己的仓库，在构建前将环境变量 `SCRIPT_BASE` 设为自己的 dist 原始文件网址。

```sh
git apply --directory=BabyBackup/siri-llm --check qx.patch
git apply --directory=BabyBackup/siri-llm qx.patch
npm ci --ignore-scripts --replace-registry-host=always --registry=https://registry.npmjs.org
npm test
node build-qx.mjs
```

[MIT 许可](LICENSE) · [第三方声明](NOTICE) · [@nsnanocat/util 的 Apache-2.0 许可](licenses/NSNanoCat-util.txt)
