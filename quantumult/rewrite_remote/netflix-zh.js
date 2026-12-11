// Netflix 简体中文 | Quantumult X
// Only rewrite the display-language mutation; no logging, storage or external requests.
(function () {
  let result = {};
  let changed = false;
  try {
    if ($request.method === "POST" && typeof $request.body === "string") {
      const data = JSON.parse($request.body);
      if (data && data.operationName === "LanguageSettingsTemplateSaveLanguages" &&
          data.variables && typeof data.variables.primaryLanguage === "string") {
        data.variables.primaryLanguage = "zh-SG";
        result = { body: JSON.stringify(data) };
        changed = true;
      }
    }
  } catch (_) {
    result = {};
  }
  if (changed) {
    try {
      $notify("Netflix 简体中文", "已改写语言保存请求", "目标语言：zh-SG。请刷新网页确认服务端是否保存成功。");
    } catch (_) {}
  }
  $done(result);
})();
