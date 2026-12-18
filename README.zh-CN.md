# DeepSeek Harness 会话内搜索

在 DeepSeek Harness 当前会话中搜索自己的消息和 AI 回复，显示命中片段，并跳转到原消息。搜索会读取尚未加载到页面的历史消息，结果和查询只保存在当前搜索窗口的内存中。

项目主页：[GitHub](https://github.com/chenxin13-cx/dsh-conversation-search) · [下载 v0.2.0](https://github.com/chenxin13-cx/dsh-conversation-search/releases/tag/v0.2.0)

## 功能

- 中英文关键词和字面标点搜索
- 用户消息 / AI 回复筛选
- `↑`、`↓` 选择结果，`Enter` 跳转，`Esc` 关闭
- `⌘⌥F` 打开搜索（Windows/Linux 使用 `Ctrl+Alt+F`）
- 搜索未加载历史消息
- 命中消息定位与短暂高亮
- 遵循 DSH 已有的敏感内容遮罩
- 搜索失败后可以重试

## 隐私

插件只通过 DSH 已授权的当前会话历史接口读取数据，不连接外部服务，不上传内容，也不建立持久化全文索引。搜索结果只存在于当前窗口内存中。插件不会把凭据类文本写入日志。

## 安装

支持 DeepSeek Harness `0.2.3-alpha.2` 和 `^0.3.0-rc.2`。在 **插件 → 添加插件** 中选择本地插件目录或打包文件并启用。

## 开发

```sh
npm ci
npm test
npm run build
npm pack
npm run verify:ui
```

## 版本说明

每次发布前运行测试、构建和真实 DSH 页面验证。UI 变化需要刷新 DSH 页面，Host 或配置变化需要重新加载插件或重启 DSH。
