# Embodied ML Lab

从一次示教出发，学习怎样训练模型、读懂策略输出，再用闭环执行结果判断下一步该改什么。

[从张量开始](https://wxb1870.github.io/embodied-ml-lab/learn/tensor/) · [从回报学到 PPO](https://wxb1870.github.io/embodied-ml-lab/learn/returns-bellman/) · [完整目录](https://wxb1870.github.io/embodied-ml-lab/)

## 学习路线

1. 从示教到神经网络（4 篇主线）　怎样从几条示范学出下一步位移？
2. 图像与空间位置（2 篇主线）　模型看到了盒子，能找到它的位置吗？
3. Transformer 与多模态（6 篇主线，1 篇拓展）　换一句指令，模型会看向另一件商品吗？
4. 模仿学习与闭环执行（3 篇主线）　离线误差很小，机器人为什么还会抓偏？
5. 生成模型与 VLA（5 篇主线，2 篇拓展）　两条路都能绕过去，为什么模型偏要走中间？
6. 微调与奖励学习（6 篇主线）　只有执行结果，怎样改善下一次选择？
7. 具身智能体与技能编排（5 篇主线）　夹爪闭合了，凭什么判断任务已经完成？

31 篇主线按先修关系排列。KV Cache、Score 与 SDE、DiT 与 AdaLN-Zero 可单独选读。附录收录 4 篇数学与优化基础和 9 篇 PyTorch 训练工程速查。

`content/curriculum.json` 决定首页和翻页顺序。`further` 中的课程仍可从目录进入。正文中的 `advancedSections` 保留检索和直达链接，`predict` 保存随文问题与折叠答案。

正文中的 Python 算例可以直接编辑和运行。修改只保留在当前网页会话中，刷新后恢复原例。题库中的练习草稿继续单独保存。打开“核对原例输出与推导”可查看未修改时的结果。学习包把这些短程序放在 `examples/` 下，均只使用 Python 标准库。

## 技术架构

- 课程与知识内容：`content/`（唯一内容源）
- 页面外壳与浏览器运行时代码：`content/site-shell.html`、`docs/*.js`、`docs/styles.css`
- 构建输出：`dist/`（唯一发布产物；禁止手工编辑）
- 构建：Python 组装 + Node.js 静态预渲染
- 部署：GitHub Actions 将本次校验通过的 `dist/` 直接发布到 GitHub Pages

## 构建与验证

```bash
python scripts/assemble.py
node scripts/prerender.cjs
touch dist/.nojekyll
python scripts/validate_trials.py
node scripts/validate_routes.cjs
python scripts/validate_site.py
```

每次推送 `main` 都会重新构建完整站点、验证全部课程路由及静态资源，并部署同一次构建生成的 `dist/`。不得单独更新主页 HTML 或手工修改 `dist/` 中的页面。

首次切换时，请在仓库 **Settings → Pages → Build and deployment → Source** 中选择 **GitHub Actions**。此后无需再手工选择 `docs/` 或分支目录。

课程旧版源数据保留在原始 `content/*.json` 文件中，迁移关系见 [课程归档说明](content/archive/README.md)。
