# 发布到 dsh-market

安装包是 npm 格式的预构建 tgz。当前不需要公共仓库即可在本机测试。源码、市场模板和校验文件不必随插件安装。

1. 确认仓库公开、创建已满一天，使用 MIT 许可并包含实际可运行的代码。
2. 安装 Node.js 24 和 npm。在项目根目录运行以下命令，把 OWNER/REPO 替换成真实仓库名。

```powershell
npm ci --ignore-scripts
npm run release -- OWNER/REPO
```

3. 上述命令更新 package.json 的 repository 和 homepage，运行测试，检查安装文件白名单，并在 dist 下生成安装包、SHA-256 和收录 YAML。它不会联网发布。使用 `npm run release` 可先生成本仓库的安装包和收录 YAML。
4. 将源码推到自己的仓库，建议加上 `dsh-plugin` 主题。为版本 1.1.1 创建标签 `v1.1.1` 及 GitHub Release，把刚生成的 `dsh-subagent-model-manager-1.1.1.tgz` 作为附件上传。检查 YAML 的 tarball 链接能公开下载，版本、标签与附件名要一致。
5. Fork [社区收录仓库](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)。把生成的 `OWNER__REPO.yml` 放入其 `data/plugins/` 目录，按 [贡献指南](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md) 校验并提交 PR。不要直接提交含占位符的模板。收录及上架时间由维护方决定。

参考 [市场发布指南](https://dshmarket.com/zh/guides/publish-a-plugin/)。若另行发布到 npm，先确认包名可用及仓库归属。本工程未执行 npm publish。
