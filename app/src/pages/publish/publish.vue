<template>
  <view class="page">
    <!-- 标题 -->
    <input class="title-input" v-model="title" placeholder="请输入标题（必填）" maxlength="50" />
    <view class="line"></view>

    <!-- 正文 -->
    <view class="sec-label">正文 · 支持富文本排版</view>
    <editor
      id="editor"
      class="editor"
      placeholder="在这里开始创作，或让 AI 帮你起个头 →"
      @ready="onEditorReady"
    ></editor>

    <!-- 工具栏 -->
    <view class="toolbar">
      <view class="tool" @click="insertImage">图片</view>
      <view class="tool" @click="format('list', 'bullet')">列表</view>
      <view class="tool" @click="promptLabels">#话题</view>
      <view class="tool bold" @click="format('bold')">B</view>
      <view class="tool italic" @click="format('italic')">I</view>
    </view>

    <!-- AI 创作助手 -->
    <view class="sec-title">
      <text class="sec-title-text">AI 创作助手</text>
      <text class="sec-sub">基于大语言模型，辅助内容生产</text>
    </view>
    <view class="ai-chips">
      <view
        v-for="c in aiChips"
        :key="c.key"
        class="ai-chip"
        :class="{ disabled: aiRunning }"
        @click="runAi(c)"
      >
        {{ c.label }}
      </view>
    </view>

    <!-- 封面 -->
    <view class="sec-title"><text class="sec-title-text">封面</text></view>
    <view class="cover-row">
      <view class="cover-add" @click="chooseCover">
        <image v-if="coverUrl" class="cover-preview" :src="coverUrl" mode="aspectFill" />
        <template v-else>
          <view class="cover-plus">＋</view>
          <view class="cover-tip">上传封面</view>
        </template>
      </view>
      <view class="cover-note">不设置则自动取正文第一张图</view>
    </view>

    <!-- 发布方式 -->
    <view class="sec-title"><text class="sec-title-text">发布方式</text></view>
    <view class="vis-row">
      <view class="vis-chip" :class="{ active: visibility === 1 }" @click="visibility = 1">
        🌏 发布到社区
      </view>
      <view class="vis-chip" :class="{ active: visibility === 0 }" @click="visibility = 0">
        🔒 仅自己可见
      </view>
    </view>
    <view class="vis-note">普通用户发布公开笔记后进入审核队列</view>

    <!-- 导出 PDF -->
    <view class="pdf-btn" @click="exportPdf">⤓ 导出 PDF</view>

    <!-- 底部按钮 -->
    <view class="btn-row">
      <button class="btn draft" :disabled="saving" @click="save(0)">存草稿</button>
      <button class="btn primary" :disabled="saving" @click="save(1)">
        {{ saving ? "提交中…" : "发布" }}
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, getCurrentInstance } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { createNoteApi, aiChatApi } from "@/api";
import { baseUrl, fileUrl } from "@/config";
import { getToken } from "@/utils/request";

const title = ref("");
const introduce = ref("");
const labelText = ref("");
const visibility = ref(1);
const cover = ref("");
const coverUrl = ref("");
const saving = ref(false);
const aiRunning = ref(false);
const editorCtx = ref<any>(null);

const aiChips = [
  { key: "continue", label: "智能续写" },
  { key: "polish", label: "润色改写" },
  { key: "title", label: "生成标题" },
  { key: "summary", label: "生成摘要" },
  { key: "image", label: "配图建议" },
  { key: "topic", label: "话题推荐" },
];

onShow(() => {
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
  }
});

function onEditorReady() {
  uni.createSelectorQuery()
    .in(getCurrentInstance()?.proxy)
    .select("#editor")
    .context((res: any) => {
      editorCtx.value = res.context;
    })
    .exec();
}

function format(name: string, value?: any) {
  editorCtx.value?.format(name, value);
}

function promptLabels() {
  uni.showModal({
    title: "添加话题",
    editable: true,
    placeholderText: "多个话题用逗号分隔",
    success: (r) => {
      if (r.confirm && r.content) labelText.value = r.content;
    },
  });
}

function uploadImage(cb: (filename: string, fullUrl: string) => void) {
  uni.chooseImage({
    count: 1,
    success: (res) => {
      uni.showLoading({ title: "上传中…" });
      uni.uploadFile({
        url: baseUrl + "/upload",
        filePath: res.tempFilePaths[0],
        name: "file",
        header: { Authorization: `Bearer ${getToken()}` },
        success: (up) => {
          try {
            const body = JSON.parse(up.data);
            if (body.code === 200 && body.data) {
              const filename = body.data.url || body.data.filename || "";
              cb(filename, fileUrl(filename));
            } else {
              uni.showToast({ title: body.message || "上传失败", icon: "none" });
            }
          } catch {
            uni.showToast({ title: "上传失败", icon: "none" });
          }
        },
        fail: () => uni.showToast({ title: "上传失败", icon: "none" }),
        complete: () => uni.hideLoading(),
      });
    },
  });
}

function insertImage() {
  uploadImage((_f, fullUrl) => {
    editorCtx.value?.insertImage({ src: fullUrl, width: "100%" });
  });
}

function chooseCover() {
  uploadImage((filename, fullUrl) => {
    cover.value = filename;
    coverUrl.value = fullUrl;
  });
}

function getEditorText(): Promise<{ html: string; text: string }> {
  return new Promise((resolve) => {
    if (!editorCtx.value) return resolve({ html: "", text: "" });
    editorCtx.value.getContents({
      success: (res: any) => resolve({ html: res.html || "", text: (res.text || "").trim() }),
      fail: () => resolve({ html: "", text: "" }),
    });
  });
}

async function runAi(chip: { key: string; label: string }) {
  if (aiRunning.value) return;
  const { text } = await getEditorText();
  const t = title.value.trim();
  if (!t && !text) {
    uni.showToast({ title: "先写个标题或正文，AI 才有素材", icon: "none" });
    return;
  }
  aiRunning.value = true;
  uni.showLoading({ title: `AI ${chip.label}中…`, mask: true });
  const base = `标题《${t}》${text ? `\n正文：\n${text.slice(0, 1500)}` : ""}`;
  const prompts: Record<string, string> = {
    continue: `${base}\n请顺着上面的内容与口吻续写 200 字左右正文，直接输出续写部分，不要重复已有内容。`,
    polish: `${base}\n请润色改写上面的正文，保持原意，语言更流畅自然，直接输出改写后的全文。`,
    title: `${base}\n请给这篇笔记起 3 个吸引人的标题，每行一个，不要编号。`,
    summary: `${base}\n请用一句话概括这篇笔记的内容（30 字以内），直接输出这句话。`,
    image: `${base}\n请给这篇笔记提 3 条配图建议（拍什么画面、什么风格），简短分点输出。`,
    topic: `${base}\n请给这篇笔记推荐 3 个话题标签，用逗号分隔，只输出标签词。`,
  };
  try {
    const res = await aiChatApi({ message: prompts[chip.key], rag: false });
    const out = (res.response || "").trim();
    if (!out) return;
    if (chip.key === "title") {
      title.value = out.split("\n").map((s) => s.trim()).filter(Boolean)[0] || out;
    } else if (chip.key === "summary") {
      introduce.value = out.replace(/^「|」$/g, "");
      uni.showToast({ title: "摘要已填入简介", icon: "none" });
    } else if (chip.key === "topic") {
      labelText.value = out.replace(/#/g, "");
      uni.showToast({ title: "话题已填入", icon: "none" });
    } else if (chip.key === "image") {
      uni.showModal({ title: "配图建议", content: out, showCancel: false });
    } else if (chip.key === "continue" || chip.key === "polish") {
      const html = out.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => `<p>${l}</p>`).join("");
      if (chip.key === "continue") {
        const cur = await getEditorText();
        editorCtx.value?.setContents({ html: (cur.html || "") + html });
      } else {
        editorCtx.value?.setContents({ html });
      }
    }
  } catch {
    /* request.ts 已提示 */
  } finally {
    uni.hideLoading();
    aiRunning.value = false;
  }
}

function firstImg(html: string): string {
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? m[1] : "";
}

function save(state: 0 | 1) {
  if (saving.value) return;
  if (!editorCtx.value) {
    uni.showToast({ title: "编辑器还没准备好", icon: "none" });
    return;
  }
  editorCtx.value.getContents({
    success: async (res: any) => {
      const html: string = res.html || "";
      const text: string = (res.text || "").trim();
      if (!title.value.trim()) {
        uni.showToast({ title: "标题必填", icon: "none" });
        return;
      }
      if (state === 1 && !text) {
        uni.showToast({ title: "发布需要正文内容", icon: "none" });
        return;
      }
      saving.value = true;
      try {
        await createNoteApi({
          title: title.value.trim(),
          introduce: introduce.value.trim(),
          label: labelText.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
          cover: cover.value || firstImg(html),
          content: html,
          visibility: visibility.value,
          state,
        });
        uni.showToast({
          title: state === 1 ? (visibility.value === 1 ? "已发布，等待审核" : "已发布（仅自己可见）") : "已存草稿",
          icon: "success",
        });
        title.value = "";
        introduce.value = "";
        labelText.value = "";
        cover.value = "";
        coverUrl.value = "";
        editorCtx.value?.setContents({ html: "" });
        setTimeout(() => uni.navigateBack(), 600);
      } catch {
        /* request.ts 已提示 */
      } finally {
        saving.value = false;
      }
    },
  });
}

// 导出 PDF：调用后端导出接口（见 backend；未配置时给出提示）
async function exportPdf() {
  const { html, text } = await getEditorText();
  if (!title.value.trim() || !text) {
    uni.showToast({ title: "先写好标题和正文再导出", icon: "none" });
    return;
  }
  uni.showLoading({ title: "生成 PDF 中…", mask: true });
  try {
    const res: any = await new Promise((resolve, reject) => {
      uni.request({
        url: baseUrl + "/exportPdf",
        method: "POST",
        timeout: 60000,
        header: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        data: { title: title.value.trim(), content: html, introduce: introduce.value.trim() },
        success: (r) => resolve(r.data),
        fail: reject,
      });
    });
    if (res && res.code === 200 && res.data && res.data.url) {
      uni.showModal({
        title: "PDF 已生成",
        content: `文件地址：${res.data.url}\n（在浏览器打开即可下载）`,
        showCancel: false,
      });
    } else {
      uni.showToast({ title: (res && res.message) || "导出失败", icon: "none" });
    }
  } catch {
    uni.showToast({ title: "导出失败，请稍后再试", icon: "none" });
  } finally {
    uni.hideLoading();
  }
}
</script>

<style scoped>
.page {
  padding: 24rpx;
  background: #fff;
  min-height: 100vh;
}
.title-input {
  height: 80rpx;
  font-size: 34rpx;
  font-weight: 700;
  color: #1e2025;
}
.line {
  height: 1rpx;
  background: #eef0f4;
  margin: 8rpx 0 20rpx;
}
.sec-label {
  font-size: 22rpx;
  color: #b5bac2;
  margin-bottom: 12rpx;
}
.editor {
  background: #f5f7fa;
  border-radius: 20rpx;
  padding: 24rpx;
  min-height: 380rpx;
  height: 42vh;
  font-size: 28rpx;
  box-sizing: border-box;
}
.toolbar {
  display: flex;
  gap: 16rpx;
  margin-top: 20rpx;
}
.tool {
  background: #f5f7fa;
  border-radius: 12rpx;
  padding: 12rpx 26rpx;
  font-size: 24rpx;
  color: #1e2025;
}
.tool.bold {
  font-weight: 700;
}
.tool.italic {
  font-style: italic;
}
.sec-title {
  display: flex;
  align-items: baseline;
  margin: 36rpx 0 18rpx;
}
.sec-title-text {
  font-size: 28rpx;
  font-weight: 700;
  color: #1e2025;
}
.sec-sub {
  font-size: 20rpx;
  color: #b5bac2;
  margin-left: 16rpx;
}
.ai-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}
.ai-chip {
  background: #eaefff;
  color: #2b5aed;
  font-size: 22rpx;
  font-weight: 500;
  padding: 14rpx 0;
  width: calc(33.33% - 11rpx);
  text-align: center;
  border-radius: 12rpx;
}
.ai-chip.disabled {
  opacity: 0.5;
}
.cover-row {
  display: flex;
  align-items: center;
  gap: 24rpx;
}
.cover-add {
  width: 160rpx;
  height: 120rpx;
  background: #f5f7fa;
  border-radius: 16rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.cover-plus {
  font-size: 40rpx;
  color: #b5bac2;
}
.cover-tip {
  font-size: 20rpx;
  color: #b5bac2;
  margin-top: 4rpx;
}
.cover-preview {
  width: 100%;
  height: 100%;
}
.cover-note {
  font-size: 20rpx;
  color: #b5bac2;
  flex: 1;
}
.vis-row {
  display: flex;
  gap: 20rpx;
}
.vis-chip {
  padding: 14rpx 28rpx;
  border-radius: 999rpx;
  font-size: 24rpx;
  background: #f5f7fa;
  color: #8a8f99;
  border: 1rpx solid transparent;
}
.vis-chip.active {
  background: #2b5aed;
  color: #fff;
}
.vis-note {
  font-size: 20rpx;
  color: #b5bac2;
  margin-top: 12rpx;
}
.pdf-btn {
  margin-top: 32rpx;
  border: 1rpx solid #2b5aed;
  color: #2b5aed;
  border-radius: 999rpx;
  text-align: center;
  padding: 18rpx 0;
  font-size: 26rpx;
  font-weight: 500;
}
.btn-row {
  display: flex;
  gap: 24rpx;
  margin: 40rpx 0 24rpx;
}
.btn {
  flex: 1;
  height: 88rpx;
  line-height: 88rpx;
  border-radius: 999rpx;
  font-size: 30rpx;
}
.btn.draft {
  background: #eef0f5;
  color: #1e2025;
}
.btn.primary {
  background: #2b5aed;
  color: #fff;
}
.btn[disabled] {
  opacity: 0.6;
}
</style>
