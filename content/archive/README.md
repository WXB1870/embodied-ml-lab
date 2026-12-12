# 旧课程内容归档

课程目录由 `content/curriculum.json` 维护。旧分卷同时保留已恢复的主线讲义和未编入目录的历史讲义。

## 原始课程源文件与归档分卷

- `content/foundations.json`
- `content/architecture.json`
- `content/vla.json`
- `content/foundations_p0.json`
- `content/architecture_p0.json`
- `content/vla_p0.json`
- `content/generative.json`
- `content/policy-models.json`
- `content/vla-architecture.json`
- `content/topics/`
- `content/archive/legacy-curriculum-part-1a.json`、`legacy-curriculum-part-1b.json`、`legacy-curriculum-part-2.json`：旧课程的可检索归档分卷。

## 迁移原则

1. 构建时优先读取 `sourceFiles`，再从 `legacySourceFiles` 按 ID 补齐讲义。同名课程只取第一份。
2. 目录已收录概率、图像预处理、Transformer、动作表示和回报估计。修订这些内容时直接编辑对应分卷。
3. 未编入目录的课程以 `module: legacy` 进入运行数据，不参与主线翻页。已合并的旧网址继续使用兼容映射。
4. 数学、优化与训练工程速查按附录分组查阅。

## 课程边界

本网站不纳入 3D 空间几何、相机/手眼标定、点云、SE(3) 运动学、物理仿真、Sim2Real、域随机化与 WBC。
