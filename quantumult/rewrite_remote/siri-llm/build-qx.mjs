// 在已应用 qx.patch 且安装依赖的上游 siri-llm 目录中运行。
import { build } from "esbuild";
import { writeFileSync } from "node:fs";
import { bundleOptions } from "./bundle-options.mjs";
import { renderQuanX } from "./src/module.mjs";

const scriptBase = process.env.SCRIPT_BASE || "https://raw.githubusercontent.com/jimmymitlavigne/PinkRules/master/quantumult/rewrite_remote/siri-llm/dist";
const { "SiriLLM.panel": surgePanel, ...entryPoints } = bundleOptions.entryPoints;
await build({ ...bundleOptions, entryPoints });
const lines = renderQuanX({ scriptBase }).split("\n");
const hosts = lines.find(line => line.startsWith("hostname = "));
const rules = lines.filter(line => line.startsWith("^"));
if (!hosts || rules.length !== 4) throw new Error("请检查上游 QX 规则格式");
writeFileSync("siri-llm.conf", [
	"# Siri 大模型 · Quantumult X | baby 1.6.2 + QX 适配",
	"# iOS 设置 → 千问 → 反馈与申诉。请在本地面板填写密钥。",
	hosts, ...rules, "",
].join("\n"));
