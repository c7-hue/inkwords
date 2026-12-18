<template>
  <view class="page">
    <!-- 头部 -->
    <view class="header">
      <text class="title">创作中心</text>
      <view class="new-btn" @click="goPublish">✏️ 新建</view>
    </view>

    <!-- AI 助手卡 -->
    <view class="ai-card" @click="goAi">
      <view class="ai-title">✨ AI 创作助手</view>
      <view class="ai-sub">智能续写 · 润色改写 · 生成标题 · RAG 笔记问答</view>
      <view class="ai-go">立即使用</view>
    </view>

    <!-- 功能列表 -->
    <view class="rows">
      <view v-for="r in rows" :key="r.path" class="row" @click="go(r.path)">
        <view class="row-icon" :style="{ background: r.color }">{{ r.icon }}</view>
        <text class="row-title">{{ r.title }}</text>
        <text class="row-extra">{{ r.extra }}</text>
        <text class="row-arrow">›</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { myNotesApi, subsetApi, getFileApi } from "@/api";

const rows = ref([
  { icon: "笔", color: "#2B5AED", title: "我的笔记", extra: "", path: "/pages/notes/notes" },
  { icon: "稿", color: "#D48806", title: "我的草稿", extra: "", path: "/pages/notes/notes?drafts=1" },
  { icon: "档", color: "#18A058", title: "数据档案", extra: "截图识别·趋势", path: "/pages/archive/archive" },
  { icon: "集", color: "#7C5AED", title: "合集管理", extra: "", path: "/pages/album/album" },
  { icon: "图", color: "#0EA5E9", title: "图片管理", extra: "", path: "/pages/files/files" },
  { icon: "设", color: "#8A8F99", title: "账号设置", extra: "资料·密码", path: "/pages/edit-profile/edit-profile" },
]);

async function loadCounts() {
  try {
    const [notes, drafts, subsets, files] = await Promise.all([
      myNotesApi({ pageSize: 1, nowPage: 1 }),
      myNotesApi({ pageSize: 1, nowPage: 1, filter: "drafts" }),
      subsetApi({ classify: 0 }),
      getFileApi({ pageSize: 1, nowPage: 1 }),
    ]);
    rows.value[0].extra = `${notes.total ?? 0} 篇`;
    rows.value[1].extra = `${drafts.total ?? 0} 篇`;
    const sub = Array.isArray(subsets) ? subsets : subsets.list || [];
    rows.value[3].extra = `${sub.length} 个合集`;
    const fc = files.count ?? files.total ?? 0;
    rows.value[4].extra = `${fc >= 0 ? fc : (files.list || []).length} 张`;
  } catch {
    /* 忽略计数失败 */
  }
}

function go(path: string) {
  uni.navigateTo({ url: path });
}
function goPublish() {
  uni.navigateTo({ url: "/pages/publish/publish" });
}
function goAi() {
  uni.navigateTo({ url: "/pages/ai/ai" });
}

onShow(() => {
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
    return;
  }
  loadCounts();
});
</script>

<style scoped>
.page {
  padding: 24rpx;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 28rpx;
}
.title {
  font-size: 40rpx;
  font-weight: 700;
  color: #1e2025;
}
.new-btn {
  background: #2b5aed;
  color: #fff;
  font-size: 24rpx;
  font-weight: 600;
  padding: 14rpx 30rpx;
  border-radius: 999rpx;
}
.ai-card {
  background: linear-gradient(135deg, #2b5aed, #4a73f0);
  border-radius: 24rpx;
  padding: 32rpx;
  margin-bottom: 32rpx;
}
.ai-title {
  color: #fff;
  font-size: 30rpx;
  font-weight: 700;
}
.ai-sub {
  color: #c7d4fb;
  font-size: 20rpx;
  margin-top: 10rpx;
}
.ai-go {
  display: inline-block;
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
  font-size: 20rpx;
  padding: 8rpx 28rpx;
  border-radius: 999rpx;
  margin-top: 18rpx;
}
.rows {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.row {
  background: #fff;
  border-radius: 20rpx;
  padding: 26rpx 28rpx;
  display: flex;
  align-items: center;
}
.row-icon {
  width: 64rpx;
  height: 64rpx;
  border-radius: 16rpx;
  color: #fff;
  font-size: 28rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}
.row-title {
  font-size: 28rpx;
  font-weight: 500;
  color: #1e2025;
  margin-left: 24rpx;
  flex: 1;
}
.row-extra {
  font-size: 22rpx;
  color: #8a8f99;
  margin-right: 12rpx;
}
.row-arrow {
  font-size: 36rpx;
  color: #b5bac2;
}
</style>
