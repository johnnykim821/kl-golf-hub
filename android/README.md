# KL Fairway 安卓版

Android 8.0 起，建议保持系统 WebView 最新。客户端联网打开正式站，账号和云端数据沿用网站，登录会话和本地记录与浏览器隔离。没有打包网站数据、球场凭据或本机订场脚本。只声明互联网权限。下载纪念卡使用系统文件选择器。

## 构建发布包

需要 JDK 17、Android SDK Platform 36、Build Tools 36.0.0、zip 和 shasum。设置 ANDROID_HOME，并将 JDK 的 bin 目录加入 PATH。签名目录默认位于 ~/.local/share/kl-fairway/android，也可以通过 KL_SIGNING_DIR 指定。必须保管好原始 release.p12 和 release.pass 的加密备份，不要提交到仓库。签名别名为 fairway。

1. 修改原生功能时递增 AndroidManifest.xml 中的 versionCode 并更新 versionName。网站内容按现有 Pages 流程更新。
2. 在项目根目录执行 `android/build.sh`，检查签名、对齐和哈希。证书 SHA-256 应为 `152906768b99fd7c1f25b5825ce0b50b8bd09ac2bcd00c0a935a7cdd5ce9c17f`。
3. 在隔离的模拟器用 `adb install -r android/build/KL-Fairway.apk` 验收。检查冷启动、系统栏和键盘、登录弹窗返回、栏目切换、球局只读浏览、保存纪念卡、全新安装断网启动与重试。不执行真实订场或改单。
4. 将通过验收的文件复制为 public/downloads/KL-Fairway.apk，构建网站后比较 dist/downloads 中的文件。Pages 发布后重新下载并核对哈希及签名。回退客户端需要用原密钥和更高版本号重发，避免卸载导致本地记录丢失。
